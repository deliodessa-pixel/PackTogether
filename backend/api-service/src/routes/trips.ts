import { Hono } from 'hono'
import { and, asc, desc, eq } from 'drizzle-orm'
import { copyBeforeTripItems, guessCategory, taskBodyToRow } from './tasks-shared'
import type { HonoEnv } from '../env'
import { authMiddleware } from '../middleware/auth'
import { createDb, schema, type DB } from '../db/client'
import { Storage } from '../platform/storage'
import { noteFailedAttempt, sharingAdmin, tooManyAttempts } from './shared'

const { trips, tripMembers, travelers, items, documents, activity, tripTasks } = schema

const CATEGORIES = ['clothes', 'toiletries', 'medicine', 'documents', 'baby', 'electronics', 'shopping', 'before_trip', 'other'] as const
const STATUSES = ['packed', 'need', 'not_ready', 'bought'] as const
const SHOPPING = ['none', 'need', 'bought'] as const

/** The old single status column, kept in step for anything that still reads it. */
const legacyStatus = (packed: boolean, shopping: string) =>
  packed ? 'packed' : shopping === 'need' ? 'need' : shopping === 'bought' ? 'bought' : 'not_ready'

type ItemInput = { packed?: boolean; shopping?: string; notes?: string; qty?: number; name?: string; category?: string }

/** Reads packed / shopping / notes from a body, accepting the old `status` too. */
function readItemFields(b: Record<string, unknown>): ItemInput {
  const out: ItemInput = {}
  if (STATUSES.includes(b.status as never)) {
    const st = String(b.status)
    out.packed = st === 'packed'
    if (st === 'need' || st === 'bought') out.shopping = st
  }
  if (typeof b.packed === 'boolean') out.packed = b.packed
  if (SHOPPING.includes(b.shopping as never)) out.shopping = String(b.shopping)
  if (typeof b.notes === 'string') out.notes = clean(b.notes, 300)
  if (b.qty !== undefined) out.qty = Math.max(1, Math.min(999, Number(b.qty) || 1))
  if (clean(b.name, 80)) out.name = clean(b.name, 80)
  if (CATEGORIES.includes(b.category as never)) out.category = String(b.category)
  return out
}
const DOC_KINDS = ['flight', 'hotel', 'insurance', 'other'] as const

const uid = () => crypto.randomUUID()
const inviteCode = () => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  for (const b of crypto.getRandomValues(new Uint8Array(6))) out += alphabet[b % alphabet.length]
  return out
}
const clean = (v: unknown, max = 120) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export const tripRoutes = new Hono<HonoEnv>()
tripRoutes.use('/trips/*', authMiddleware)
tripRoutes.use('/trips', authMiddleware)

async function membership(db: DB, tripId: string, userId: string) {
  const rows = await db.select().from(tripMembers).where(and(eq(tripMembers.trip_id, tripId), eq(tripMembers.user_id, userId))).limit(1)
  return rows[0] ?? null
}

const TRIAL_DAYS = 30
const MAX_FILE = 15 * 1024 * 1024
const FILE_TYPES: Record<string, string> = {
  'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/heic': 'heic', 'image/heif': 'heic', 'image/webp': 'webp',
}


/**
 * What the trip's plan allows. Explore (or the 30-day trial) can upload files. Files that were
 * uploaded stay viewable, downloadable and removable on any plan: a downgrade never deletes them.
 */
function accessOf(trip: { plan: string; created_at: Date } | undefined) {
  const created = trip ? new Date(trip.created_at).getTime() : Date.now()
  const trialEndsAt = new Date(created + TRIAL_DAYS * 86400000)
  const trial = trip?.plan !== 'explore' && Date.now() < trialEndsAt.getTime()
  const explore = trip?.plan === 'explore' || trial
  return { plan: trip?.plan === 'explore' ? 'explore' : 'pack', trial, trialEndsAt: trialEndsAt.toISOString(), canUpload: explore, canOpenFiles: true }
}

const formatSize = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

async function bundle(db: DB, tripId: string, userId: string) {
  await db.update(tripMembers).set({ last_seen: new Date() }).where(and(eq(tripMembers.trip_id, tripId), eq(tripMembers.user_id, userId)))
  const [trip] = await db.select().from(trips).where(eq(trips.id, tripId))
  const [members, people, its, docs, acts] = await Promise.all([
    db.select().from(tripMembers).where(eq(tripMembers.trip_id, tripId)).orderBy(asc(tripMembers.id)),
    db.select().from(travelers).where(eq(travelers.trip_id, tripId)).orderBy(asc(travelers.position)),
    db.select().from(items).where(eq(items.trip_id, tripId)).orderBy(asc(items.name)),
    db.select().from(documents).where(eq(documents.trip_id, tripId)).orderBy(asc(documents.created_at)),
    db.select().from(activity).where(eq(activity.trip_id, tripId)).orderBy(desc(activity.created_at)).limit(30),
  ])
  // Legacy "Before the Trip" packing entries become Before We Go tasks once. The items stay as they are.
  const tasks = await copyBeforeTripItems(db, tripId, its)
  // Which family member this account is: the one they chose, else a traveler with the same name.
  const mine = members.find((m) => m.user_id === userId)
  const byName = people.find((p) => p.name.trim().toLowerCase() === mine?.display_name.trim().toLowerCase())
  const meTraveler = people.find((p) => p.id === mine?.traveler_id) ?? byName
  return {
    trip,
    me: userId,
    meTravelerId: meTraveler?.id ?? null,
    members: members.map((m) => ({ userId: m.user_id, name: m.display_name, lastSeen: m.last_seen, travelerId: m.traveler_id })),
    travelers: people,
    items: its,
    // The storage key never leaves the server; the app only learns that a file exists.
    documents: docs.map(({ storage_key, ...d }) => ({ ...d, has_file: !!storage_key })),
    activity: acts,
    // Family-only. Never added to the companion (shared) routes.
    tasks,
    access: accessOf(trip),
  }
}

async function log(db: DB, tripId: string, actor: string, verb: string, subject: string, kind = 'check') {
  await db.insert(activity).values({ trip_id: tripId, actor, verb, subject, kind })
}

// The user's trip (most recent membership), or null.
tripRoutes.get('/trips/mine', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const userId = c.get('userId')
  const rows = await db.select().from(tripMembers).where(eq(tripMembers.user_id, userId)).orderBy(desc(tripMembers.id)).limit(1)
  if (!rows[0]) return c.json({ trip: null })
  return c.json(await bundle(db, rows[0].trip_id, userId))
})

tripRoutes.post('/trips', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const userId = c.get('userId')
  const body = await c.req.json<Record<string, unknown>>()
  const me = clean(body.displayName, 40) || 'Me'
  const id = uid()
  await db.insert(trips).values({
    id,
    name: clean(body.name) || 'Prague & Windsor',
    start_date: clean(body.startDate, 10) || '2026-12-03',
    end_date: clean(body.endDate, 10) || '2026-12-11',
    stops: [
      { name: 'Prague', start: '2026-12-03', end: '2026-12-06', icon: 'city' },
      { name: 'Windsor Resort', start: '2026-12-06', end: '2026-12-08', icon: 'mountain' },
      { name: 'Prague', start: '2026-12-08', end: '2026-12-10', icon: 'city' },
    ],
    invite_code: inviteCode(),
    created_by: userId,
  })
  await db.insert(tripMembers).values({ trip_id: id, user_id: userId, display_name: me })

  const names: { name: string; kind: string }[] = Array.isArray(body.travelers) && body.travelers.length
    ? (body.travelers as unknown[]).slice(0, 8).map((n, i) => ({ name: clean(n, 30) || `Traveler ${i + 1}`, kind: i >= 2 ? 'child' : 'adult' }))
    : [{ name: me, kind: 'adult' }, { name: 'Dima', kind: 'adult' }, { name: 'Olivia', kind: 'child' }, { name: 'Dominic', kind: 'baby' }]
  if (names.length === 4 && names[3]) names[3].kind = 'baby'
  const people = names.map((p, i) => ({ id: uid(), trip_id: id, name: p.name, kind: p.kind, position: i }))
  await db.insert(travelers).values(people)

  if (body.seed !== false) {
    const seed: [number, string, string, number, string][] = []
    const forAll = (cat: string, list: [string, number, string][], who: number[]) =>
      who.forEach((p) => list.forEach(([n, q, s]) => seed.push([p, cat, n, q, s])))
    // First traveler gets the exact list from the mockup.
    forAll('clothes', [
      ['Thermal sets (top + leggings)', 2, 'packed'], ['Snow pants (waterproof)', 1, 'need'], ['Sweaters / fleece', 3, 'not_ready'],
      ['Winter coat', 1, 'packed'], ['Everyday tops', 5, 'not_ready'], ['Wool socks', 6, 'packed'], ['Beanie & scarf', 1, 'packed'],
      ['Snow boots', 1, 'packed'], ['Pajamas', 2, 'packed'], ['Swimsuit (resort pool)', 1, 'packed'],
    ], [0])
    forAll('clothes', [['Thermal sets', 2, 'packed'], ['Winter coat', 1, 'packed'], ['Ski gloves', 1, 'not_ready'], ['Jeans', 2, 'packed'], ['Wool socks', 5, 'not_ready']], [1])
    forAll('clothes', [['Snowsuit', 1, 'packed'], ['Mittens', 2, 'not_ready'], ['Thermal sets', 3, 'packed'], ['Pool sandals', 1, 'need']], [2])
    forAll('clothes', [['Snow pants', 1, 'need'], ['Bodysuits', 7, 'packed'], ['Fleece pram suit', 1, 'packed'], ['Hat with ear flaps', 1, 'not_ready']], [3])
    forAll('toiletries', [['Toothbrush', 1, 'packed'], ['Lip balm', 1, 'not_ready'], ['Moisturiser for cold', 1, 'not_ready']], [0, 1])
    forAll('toiletries', [['Kids toothpaste', 1, 'packed'], ['Sunscreen (snow)', 1, 'need']], [2])
    forAll('toiletries', [['Diaper refill', 1, 'need'], ['Wipes', 3, 'packed'], ['Nappy cream', 1, 'packed']], [3])
    forAll('medicine', [['Painkillers', 1, 'packed'], ['Plasters', 1, 'packed']], [0])
    forAll('medicine', [['Motion sickness tabs', 1, 'packed']], [1])
    forAll('medicine', [['Kids fever syrup', 1, 'packed'], ['Thermometer', 1, 'packed']], [2])
    forAll('medicine', [['Teething gel', 1, 'packed']], [3])
    forAll('documents', [['Passport', 1, 'packed'], ['EHIC card', 1, 'not_ready']], [0, 1, 2, 3])
    forAll('clothes', [['Extra gloves', 2, 'need']], [1])
    const rows = seed
      .filter(([p]) => people[p])
      .map(([p, category, name, qty, status]) => {
        // A starter list is a suggestion: nothing in it counts as packed until someone packs it.
        const shopping = status === 'need' ? 'need' : 'none'
        return { id: uid(), trip_id: id, traveler_id: people[p]!.id, category, name, qty, packed: false, shopping, status: legacyStatus(false, shopping) }
      })
    if (rows.length) await db.insert(items).values(rows)
    await db.insert(documents).values([
      { id: uid(), trip_id: id, kind: 'flight', title: 'Flights', subtitle: 'Dec 3 · Outgoing  |  Dec 10 · Return', lines: ['Outbound: Dec 3, 2026 (evening)', 'Return: Dec 10, 2026 (late)'], placeholder: true },
      { id: uid(), trip_id: id, kind: 'hotel', title: 'Prague Hotel', subtitle: 'Dec 3 – 6 · Hotel in Prague', lines: ['Dec 3 – 6, 2026 · Prague'], placeholder: true, image: 'prague' },
      { id: uid(), trip_id: id, kind: 'hotel', title: 'Windsor Resort', subtitle: 'Dec 6 – 8 · Špindlerův Mlýn', lines: ['Dec 6 – 8, 2026 · Špindlerův Mlýn'], placeholder: true, image: 'windsor', starred: true },
      { id: uid(), trip_id: id, kind: 'insurance', title: 'Travel Insurance', subtitle: 'Travel Insurance – Family (4)', lines: ['Family of 4 · Dec 3 – 11, 2026'], placeholder: true },
    ])
  }
  await log(db, id, me, 'started', 'the trip', 'edit')
  return c.json(await bundle(db, id, userId))
})

tripRoutes.post('/trips/join', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const userId = c.get('userId')
  const body = await c.req.json<Record<string, unknown>>()
  if (await tooManyAttempts(db, 'join', userId)) return c.json({ error: 'Too many tries. Wait an hour and try the code again.' }, 429)
  const code = clean(body.code, 12).toUpperCase()
  const [trip] = code ? await db.select().from(trips).where(eq(trips.invite_code, code)).limit(1) : []
  if (!trip) {
    await noteFailedAttempt(db, 'join', userId)
    return c.json({ error: 'No trip has that code. Check it with whoever invited you.' }, 404)
  }
  const name = clean(body.displayName, 40) || 'Traveler'
  if (!(await membership(db, trip.id, userId))) {
    await db.insert(tripMembers).values({ trip_id: trip.id, user_id: userId, display_name: name })
    await log(db, trip.id, name, 'joined', 'the trip', 'edit')
  }
  return c.json(await bundle(db, trip.id, userId))
})

// Everything under /trips/:id requires membership.
tripRoutes.use('/trips/:id/*', async (c, next) => {
  const db = createDb(c.env.DATABASE_URL)
  const m = await membership(db, c.req.param('id'), c.get('userId'))
  if (!m) return c.json({ error: 'not_a_member' }, 403)
  c.set('memberName', m.display_name)
  await next()
})

// Who the trip is shared with outside the family (owner manages; any member can look).
tripRoutes.route('/trips/:id/sharing', sharingAdmin)

tripRoutes.get('/trips/:id/state', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  return c.json(await bundle(db, c.req.param('id'), c.get('userId')))
})

tripRoutes.patch('/trips/:id/info', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const b = await c.req.json<Record<string, unknown>>()
  const patch: Partial<typeof trips.$inferInsert> = {}
  if (clean(b.name)) patch.name = clean(b.name)
  if (clean(b.startDate, 10)) patch.start_date = clean(b.startDate, 10)
  if (clean(b.endDate, 10)) patch.end_date = clean(b.endDate, 10)
  if (Object.keys(patch).length) {
    await db.update(trips).set(patch).where(eq(trips.id, id))
    await log(db, id, (c.get('memberName') ?? 'Someone'), 'updated', 'trip details', 'edit')
  }
  return c.json(await bundle(db, id, c.get('userId')))
})

// Who am I in this family? Links the signed-in account to one traveler on the trip (or clears it).
tripRoutes.patch('/trips/:id/me', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const b = await c.req.json<Record<string, unknown>>()
  const travelerId = clean(b.travelerId, 64) || null
  if (travelerId) {
    const [t] = await db.select().from(travelers).where(and(eq(travelers.id, travelerId), eq(travelers.trip_id, id)))
    if (!t) return c.json({ error: 'That person is not on this trip.' }, 400)
  }
  await db.update(tripMembers).set({ traveler_id: travelerId }).where(and(eq(tripMembers.trip_id, id), eq(tripMembers.user_id, c.get('userId'))))
  return c.json(await bundle(db, id, c.get('userId')))
})

/** A responsible person from a body: undefined = not sent, null = nobody, else a traveler on this trip. */
async function readResponsible(db: DB, tripId: string, b: Record<string, unknown>) {
  if (!('responsibleId' in b)) return { ok: true as const, value: undefined }
  const rid = clean(b.responsibleId, 64)
  if (!rid) return { ok: true as const, value: null }
  const [t] = await db.select().from(travelers).where(and(eq(travelers.id, rid), eq(travelers.trip_id, tripId)))
  return t ? { ok: true as const, value: t.id, name: t.name } : { ok: false as const }
}

tripRoutes.post('/trips/:id/travelers', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const b = await c.req.json<Record<string, unknown>>()
  const name = clean(b.name, 30)
  if (!name) return c.json({ error: 'Give the traveler a name.' }, 400)
  const kind = ['adult', 'child', 'baby'].includes(String(b.kind)) ? String(b.kind) : 'adult'
  const existing = await db.select().from(travelers).where(eq(travelers.trip_id, id))
  await db.insert(travelers).values({ id: uid(), trip_id: id, name, kind, position: existing.length })
  await log(db, id, (c.get('memberName') ?? 'Someone'), 'added', name, 'edit')
  return c.json(await bundle(db, id, c.get('userId')))
})

tripRoutes.post('/trips/:id/items', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const b = await c.req.json<Record<string, unknown>>()
  const name = clean(b.name, 80)
  const travelerId = clean(b.travelerId, 64)
  const category = CATEGORIES.includes(b.category as never) ? String(b.category) : 'clothes'
  const f = readItemFields(b)
  const packed = f.packed ?? false
  const shopping = f.shopping ?? 'none'
  const qty = f.qty ?? 1
  if (!name || !travelerId) return c.json({ error: 'Name the item and pick who it is for.' }, 400)
  const [t] = await db.select().from(travelers).where(and(eq(travelers.id, travelerId), eq(travelers.trip_id, id)))
  if (!t) return c.json({ error: 'That traveler is not on this trip.' }, 400)
  const resp = await readResponsible(db, id, b)
  if (!resp.ok) return c.json({ error: 'That person is not on this trip.' }, 400)
  // "Before the Trip" lives in Before We Go now: it becomes a task, never a packing item.
  if (category === 'before_trip') {
    await db.insert(tripTasks).values({ id: uid(), trip_id: id, title: name, category: guessCategory(name), notes: f.notes ?? '', responsible_id: resp.value ?? null, created_by: c.get('memberName') ?? '' })
    await log(db, id, (c.get('memberName') ?? 'Someone'), 'added a to-do', name, 'edit')
    return c.json(await bundle(db, id, c.get('userId')))
  }
  await db.insert(items).values({ id: uid(), trip_id: id, traveler_id: travelerId, responsible_id: resp.value ?? null, category, name, qty, packed, shopping, notes: f.notes ?? '', status: legacyStatus(packed, shopping) })
  await log(db, id, (c.get('memberName') ?? 'Someone'), shopping === 'need' ? 'added to buy' : 'added', `${name} – ${t.name}`, shopping === 'need' ? 'buy' : 'edit')
  return c.json(await bundle(db, id, c.get('userId')))
})

tripRoutes.patch('/trips/:id/items/:itemId', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const itemId = c.req.param('itemId')
  const b = await c.req.json<Record<string, unknown>>()
  const [it] = await db.select().from(items).where(and(eq(items.id, itemId), eq(items.trip_id, id)))
  if (!it) return c.json({ error: 'not_found' }, 404)
  const f = readItemFields(b)
  const resp = await readResponsible(db, id, b)
  if (!resp.ok) return c.json({ error: 'That person is not on this trip.' }, 400)
  // Packing and shopping only change when sent: assigning someone never packs or buys anything.
  const packed = f.packed ?? it.packed
  const shopping = f.shopping ?? it.shopping
  const patch: Partial<typeof items.$inferInsert> = { ...f, packed, shopping, status: legacyStatus(packed, shopping), updated_at: new Date() }
  if (resp.value !== undefined) patch.responsible_id = resp.value
  await db.update(items).set(patch).where(eq(items.id, itemId))
  const [t] = await db.select().from(travelers).where(eq(travelers.id, it.traveler_id))
  const subject = `${it.name} – ${t?.name ?? ''}`
  const who = c.get('memberName') ?? 'Someone'
  if (packed !== it.packed) await log(db, id, who, packed ? 'packed' : 'unpacked', subject, packed ? 'check' : 'edit')
  if (resp.value !== undefined && resp.value !== it.responsible_id) {
    await log(db, id, who, resp.value ? `asked ${resp.name} to pack` : 'unassigned', it.name, 'edit')
  }
  if (shopping !== it.shopping) {
    const verb = shopping === 'bought' ? 'marked as Bought' : shopping === 'need' ? 'added to buy' : 'took off the shopping list'
    await log(db, id, who, verb, subject, shopping === 'bought' ? 'check' : shopping === 'need' ? 'buy' : 'edit')
  }
  return c.json(await bundle(db, id, c.get('userId')))
})

// Import: adds new items and, only for the rows the person chose to merge, updates existing ones.
tripRoutes.post('/trips/:id/items/import', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const b = await c.req.json<{ add?: Record<string, unknown>[]; merge?: Record<string, unknown>[] }>()
  const add = Array.isArray(b.add) ? b.add.slice(0, 500) : []
  const merge = Array.isArray(b.merge) ? b.merge.slice(0, 500) : []
  const people = await db.select().from(travelers).where(eq(travelers.trip_id, id))
  const ids = new Set(people.map((p) => p.id))
  // Imported "Before the Trip" lines become Before We Go tasks (To Do), not packing items.
  const taskRows = add.flatMap((r) => {
    const f = readItemFields(r)
    if (f.category !== 'before_trip' || !f.name) return []
    return [{ id: uid(), trip_id: id, title: f.name, category: guessCategory(f.name), notes: f.notes ?? '', created_by: c.get('memberName') ?? '' }]
  })
  if (taskRows.length) await db.insert(tripTasks).values(taskRows)
  const rows = add.filter((r) => r.category !== 'before_trip').flatMap((r) => {
    const f = readItemFields(r)
    const travelerId = clean(r.travelerId, 64)
    if (!f.name || !ids.has(travelerId)) return []
    const packed = f.packed ?? false
    const shopping = f.shopping ?? 'none'
    return [{ id: uid(), trip_id: id, traveler_id: travelerId, category: f.category ?? 'other', name: f.name, qty: f.qty ?? 1, packed, shopping, notes: f.notes ?? '', status: legacyStatus(packed, shopping) }]
  })
  if (rows.length) await db.insert(items).values(rows)
  let merged = 0
  for (const m of merge) {
    const itemId = clean(m.id, 64)
    const [it] = await db.select().from(items).where(and(eq(items.id, itemId), eq(items.trip_id, id)))
    if (!it) continue
    const f = readItemFields(m)
    const packed = f.packed ?? it.packed
    const shopping = f.shopping ?? it.shopping
    const notes = f.notes && !it.notes.includes(f.notes) ? [it.notes, f.notes].filter(Boolean).join(' · ').slice(0, 300) : it.notes
    await db.update(items).set({ qty: f.qty ?? it.qty, packed, shopping, notes, status: legacyStatus(packed, shopping), updated_at: new Date() }).where(eq(items.id, it.id))
    merged++
  }
  if (rows.length || merged || taskRows.length) {
    const parts = [rows.length ? `${rows.length} item${rows.length === 1 ? '' : 's'}` : '', taskRows.length ? `${taskRows.length} to-do${taskRows.length === 1 ? '' : 's'}` : '', merged ? `merged ${merged}` : ''].filter(Boolean)
    await log(db, id, c.get('memberName') ?? 'Someone', 'imported', parts.join(', '), 'edit')
  }
  return c.json(await bundle(db, id, c.get('userId')))
})

tripRoutes.delete('/trips/:id/items/:itemId', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  await db.delete(items).where(and(eq(items.id, c.req.param('itemId')), eq(items.trip_id, id)))
  return c.json(await bundle(db, id, c.get('userId')))
})

tripRoutes.post('/trips/:id/documents', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const b = await c.req.json<Record<string, unknown>>()
  const title = clean(b.title, 60)
  if (!title) return c.json({ error: 'Give the document a title.' }, 400)
  const kind = DOC_KINDS.includes(b.kind as never) ? String(b.kind) : 'other'
  const details = clean(b.details, 120)
  await db.insert(documents).values({
    id: uid(), trip_id: id, kind, title, subtitle: details, lines: details ? [details] : [],
    file_name: clean(b.fileName, 80) || null, file_size: clean(b.fileSize, 20) || null,
  })
  await log(db, id, (c.get('memberName') ?? 'Someone'), 'added', `“${title}”`, 'edit')
  return c.json(await bundle(db, id, c.get('userId')))
})

// Upload a file into the trip's private storage. Explore / trial only.
tripRoutes.post('/trips/:id/documents/upload', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const [trip] = await db.select().from(trips).where(eq(trips.id, id))
  if (!accessOf(trip).canUpload) {
    return c.json({ error: 'Uploading files is part of Explore. Your trip is on Pack, and the files already in the wallet are kept.' }, 402)
  }
  const form = await c.req.formData().catch(() => null)
  const file = form?.get('file')
  if (!form || !file || typeof file === 'string') return c.json({ error: 'Choose a file to upload.' }, 400)
  const blob = file as unknown as File
  const declared = (blob.type || '').toLowerCase().split(';')[0]!.trim()
  const hinted = clean(form.get('mime'), 40).toLowerCase()
  const mime = FILE_TYPES[declared] ? declared : hinted
  if (!FILE_TYPES[mime]) return c.json({ error: 'Upload a PDF or a photo (JPEG, PNG, HEIC or WebP).' }, 400)
  if (blob.size > MAX_FILE) return c.json({ error: 'That file is over 15 MB. Try a smaller copy.' }, 400)
  if (!blob.size) return c.json({ error: 'That file is empty.' }, 400)
  // Check the bytes look like what was claimed: PDF, JPEG, PNG, WebP or HEIC.
  const head = new Uint8Array(await blob.slice(0, 12).arrayBuffer())
  const ascii = (a: number, b: number) => String.fromCharCode(...head.slice(a, b))
  const sniffOk =
    mime === 'application/pdf' ? ascii(0, 4) === '%PDF'
    : mime === 'image/jpeg' ? head[0] === 0xff && head[1] === 0xd8
    : mime === 'image/png' ? head[0] === 0x89 && ascii(1, 4) === 'PNG'
    : mime === 'image/webp' ? ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP'
    : ascii(4, 8) === 'ftyp'
  if (!sniffOk) return c.json({ error: 'That file doesn’t look like a PDF or photo. Try exporting it again.' }, 400)
  const title = clean(form.get('title'), 60) || clean(blob.name, 60) || 'Document'
  const kind = DOC_KINDS.includes(form.get('kind') as never) ? String(form.get('kind')) : 'other'
  const details = clean(form.get('details'), 120)
  const docId = uid()
  const key = `trips/${id}/docs/${docId}`
  const name = clean(form.get('fileName'), 80) || clean(blob.name, 80) || `${title}.${FILE_TYPES[mime]}`
  await new Storage(c.env).put('storage', key, await blob.arrayBuffer(), { httpMetadata: { contentType: mime } })
  await db.insert(documents).values({
    id: docId, trip_id: id, kind, title, subtitle: details, lines: details ? [details] : [],
    file_name: name, file_size: formatSize(blob.size), mime, storage_key: key,
  })
  await log(db, id, (c.get('memberName') ?? 'Someone'), 'uploaded', `“${title}”`, 'edit')
  return c.json(await bundle(db, id, c.get('userId')))
})

// The file itself, only for signed-in trip members (membership is checked above). Never cached.
tripRoutes.get('/trips/:id/documents/:docId/file', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const [d] = await db.select().from(documents).where(and(eq(documents.id, c.req.param('docId')), eq(documents.trip_id, id)))
  if (!d?.storage_key) return c.json({ error: 'not_found' }, 404)
  const obj = await new Storage(c.env).get('storage', d.storage_key)
  if (!obj) return c.json({ error: 'not_found' }, 404)
  const name = (d.file_name ?? 'document').replace(/[^\w.\- ]+/g, '_')
  return new Response(obj.body as unknown as ReadableStream, {
    headers: {
      'Content-Type': d.mime ?? obj.httpMetadata?.contentType ?? 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(d.file_name ?? 'document')}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
})

tripRoutes.patch('/trips/:id/documents/:docId', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const b = await c.req.json<Record<string, unknown>>()
  if (typeof b.starred === 'boolean') {
    await db.update(documents).set({ starred: b.starred }).where(and(eq(documents.id, c.req.param('docId')), eq(documents.trip_id, id)))
  }
  return c.json(await bundle(db, id, c.get('userId')))
})

tripRoutes.delete('/trips/:id/documents/:docId', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const [d] = await db.select().from(documents).where(and(eq(documents.id, c.req.param('docId')), eq(documents.trip_id, id)))
  if (d) {
    if (d.storage_key) await new Storage(c.env).delete('storage', d.storage_key)
    await db.delete(documents).where(eq(documents.id, d.id))
    await log(db, id, (c.get('memberName') ?? 'Someone'), 'removed', `“${d.title}”`, 'edit')
  }
  return c.json(await bundle(db, id, c.get('userId')))
})


// ---- Before We Go (trip to-dos). Membership is checked by the /trips/:id/* middleware above. ----

const STATUS_WORDS: Record<string, string> = { todo: 'reopened', doing: 'started', done: 'finished', skipped: 'marked not needed' }

async function addTasks(db: DB, tripId: string, who: string, bodies: Record<string, unknown>[]) {
  const rows: (typeof tripTasks.$inferInsert)[] = []
  for (const b of bodies) {
    const parsed = await taskBodyToRow(db, tripId, { title: '', ...b })
    if ('error' in parsed) return { error: parsed.error }
    const resp = await readResponsible(db, tripId, b)
    if (!resp.ok) return { error: 'That person is not on this trip.' }
    // New tasks always start as To Do, templates included.
    rows.push({ ...parsed.row, id: uid(), trip_id: tripId, title: parsed.row.title!, status: 'todo', responsible_id: resp.value ?? null, created_by: who })
  }
  if (rows.length) await db.insert(tripTasks).values(rows)
  return { rows }
}

tripRoutes.post('/trips/:id/tasks', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const who = c.get('memberName') ?? 'Someone'
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({}))
  const res = await addTasks(db, id, who, [b as Record<string, unknown>])
  if ('error' in res) return c.json({ error: res.error }, 400)
  await log(db, id, who, 'added a to-do', res.rows[0]!.title, 'edit')
  return c.json(await bundle(db, id, c.get('userId')))
})

// Starter templates the person reviewed: adds only the ones they kept, all To Do.
tripRoutes.post('/trips/:id/tasks/batch', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const who = c.get('memberName') ?? 'Someone'
  const b = await c.req.json<{ tasks?: Record<string, unknown>[] }>().catch(() => ({} as { tasks?: Record<string, unknown>[] }))
  const list = Array.isArray(b.tasks) ? b.tasks.slice(0, 40) : []
  if (!list.length) return c.json({ error: 'Choose at least one task to add.' }, 400)
  const res = await addTasks(db, id, who, list)
  if ('error' in res) return c.json({ error: res.error }, 400)
  await log(db, id, who, 'added', `${res.rows.length} to-do${res.rows.length === 1 ? '' : 's'}`, 'edit')
  return c.json(await bundle(db, id, c.get('userId')))
})

tripRoutes.patch('/trips/:id/tasks/:taskId', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const who = c.get('memberName') ?? 'Someone'
  const [task] = await db.select().from(tripTasks).where(and(eq(tripTasks.id, c.req.param('taskId')), eq(tripTasks.trip_id, id)))
  if (!task) return c.json({ error: 'That task was removed by someone else.' }, 404)
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>))
  const parsed = await taskBodyToRow(db, id, b, task)
  if ('error' in parsed) return c.json({ error: parsed.error }, 400)
  const resp = await readResponsible(db, id, b)
  if (!resp.ok) return c.json({ error: 'That person is not on this trip.' }, 400)
  const patch: Partial<typeof tripTasks.$inferInsert> = { ...parsed.row, updated_at: new Date() }
  if (resp.value !== undefined) patch.responsible_id = resp.value
  // Done is only ever set by someone choosing it; it is cleared the moment the task is reopened.
  if (patch.status && patch.status !== task.status) {
    patch.completed_at = patch.status === 'done' ? new Date() : null
    patch.completed_by = patch.status === 'done' ? who : null
  }
  await db.update(tripTasks).set(patch).where(eq(tripTasks.id, task.id))
  if (patch.status && patch.status !== task.status) await log(db, id, who, STATUS_WORDS[patch.status] ?? 'updated', task.title, patch.status === 'done' ? 'check' : 'edit')
  else if (resp.value !== undefined && resp.value !== task.responsible_id) await log(db, id, who, resp.value ? `asked ${resp.name} to handle` : 'unassigned', task.title, 'edit')
  return c.json(await bundle(db, id, c.get('userId')))
})

tripRoutes.delete('/trips/:id/tasks/:taskId', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const [task] = await db.select().from(tripTasks).where(and(eq(tripTasks.id, c.req.param('taskId')), eq(tripTasks.trip_id, id)))
  if (task) {
    // A task copied from the packing list stays deleted: the copy is keyed on the item, which is kept.
    if (task.source_item_id) await db.update(tripTasks).set({ trip_id: `deleted:${id}`, updated_at: new Date() }).where(eq(tripTasks.id, task.id))
    else await db.delete(tripTasks).where(eq(tripTasks.id, task.id))
    await log(db, id, c.get('memberName') ?? 'Someone', 'removed the to-do', task.title, 'edit')
  }
  return c.json(await bundle(db, id, c.get('userId')))
})

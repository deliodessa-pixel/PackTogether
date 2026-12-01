import { Hono } from 'hono'
import { and, asc, desc, eq } from 'drizzle-orm'
import { copyBeforeTripItems, guessCategory, taskBodyToRow } from './tasks-shared'
import type { HonoEnv } from '../env'
import { authMiddleware } from '../middleware/auth'
import { createDb, schema, type DB } from '../db/client'
import { inspectUpload, cleanFileName, headHex, FORMATS, MAX_UPLOAD_MB } from '../lib/wallet-files'
import { Storage } from '../platform/storage'
import { noteFailedAttempt, sharingAdmin, tooManyAttempts } from './shared'
import { ageOn, KINDS, STARTERS, starterFor, type Kind, type Starter } from './starter-lists'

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
const DOC_KINDS = ['flight', 'hotel', 'insurance', 'car', 'transport', 'activity', 'restaurant', 'address', 'other'] as const
const ENTRY_TYPES = ['file', 'link', 'address', 'note'] as const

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


/**
 * What the trip's plan allows. Explore (or the 30-day trial) can upload files. Files that were
 * uploaded stay viewable, downloadable and removable on any plan: a downgrade never deletes them.
 */
function accessOf(trip: { plan: string; created_at: Date } | undefined) {
  const created = trip ? new Date(trip.created_at).getTime() : Date.now()
  const trialEndsAt = new Date(created + TRIAL_DAYS * 86400000)
  const trial = trip?.plan !== 'explore' && Date.now() < trialEndsAt.getTime()
  const explore = trip?.plan === 'explore' || trial
  return { plan: trip?.plan === 'explore' ? 'explore' : 'pack', trial, trialEndsAt: trialEndsAt.toISOString(), canUpload: explore, canOpenFiles: true, maxUploadMb: MAX_UPLOAD_MB }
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

const DATE = /^\d{4}-\d{2}-\d{2}$/
const MAX_TRAVELERS = 20

type TravelerInput = { name: string; kind: Kind; age: number | null; birth_date: string | null }

/** One traveler from a body. Old clients send a plain name, which becomes an adult. */
function readTraveler(v: unknown): TravelerInput | null {
  if (typeof v === 'string') return clean(v, 30) ? { name: clean(v, 30), kind: 'adult', age: null, birth_date: null } : null
  if (!v || typeof v !== 'object') return null
  const b = v as Record<string, unknown>
  const name = clean(b.name, 30)
  if (!name) return null
  return { name, kind: readKind(b.kind), age: readAge(b.age), birth_date: readBirth(b.birthDate) }
}
const readKind = (v: unknown): Kind => (KINDS.includes(v as Kind) ? (v as Kind) : 'adult')
const readAge = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = Math.floor(Number(v))
  return Number.isFinite(n) && n >= 0 && n <= 120 ? n : null
}
const readBirth = (v: unknown): string | null => {
  const s = clean(v, 10)
  if (!DATE.test(s)) return null
  const t = Date.parse(s)
  return Number.isFinite(t) && t <= Date.now() ? s : null
}
const readStarter = (b: Record<string, unknown>): Starter =>
  b.seed === false ? 'empty' : STARTERS.includes(b.starter as Starter) ? (b.starter as Starter) : 'basic'

/** Suggested items for one traveler: never packed, never marked to buy. */
function starterRows(tripId: string, startDate: string, t: { id: string; kind: string; age: number | null; birth_date: string | null }, starter: Starter) {
  const age = ageOn(t.birth_date, startDate) ?? t.age
  return starterFor(starter, readKind(t.kind), age).map(([category, name, qty]) => ({
    id: uid(), trip_id: tripId, traveler_id: t.id, category, name, qty, packed: false, shopping: 'none', status: legacyStatus(false, 'none'),
  }))
}

tripRoutes.post('/trips', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const userId = c.get('userId')
  const body = await c.req.json<Record<string, unknown>>()
  const me = clean(body.displayName, 40) || 'Me'
  const startDate = clean(body.startDate, 10)
  const endDate = clean(body.endDate, 10)
  if (!DATE.test(startDate) || !DATE.test(endDate)) return c.json({ error: 'Add the dates you leave and come back.' }, 400)
  if (endDate < startDate) return c.json({ error: 'The return date is before the start date.' }, 400)
  const id = uid()
  // A new trip starts blank: no stops, no example bookings, no people we made up.
  await db.insert(trips).values({ id, name: clean(body.name) || 'Our trip', start_date: startDate, end_date: endDate, stops: [], invite_code: inviteCode(), created_by: userId })
  await db.insert(tripMembers).values({ trip_id: id, user_id: userId, display_name: me })

  const list = Array.isArray(body.travelers) ? (body.travelers as unknown[]).map(readTraveler).filter((t): t is TravelerInput => !!t).slice(0, MAX_TRAVELERS) : []
  const people = (list.length ? list : [{ name: me, kind: 'adult' as Kind, age: null, birth_date: null }]).map((p, i) => ({ id: uid(), trip_id: id, position: i, ...p }))
  await db.insert(travelers).values(people)
  // The person creating the trip is the first traveler unless they said otherwise.
  await db.update(tripMembers).set({ traveler_id: people[0]!.id }).where(and(eq(tripMembers.trip_id, id), eq(tripMembers.user_id, userId)))

  const starter = readStarter(body)
  const rows = people.flatMap((p) => starterRows(id, startDate, p, starter))
  if (rows.length) await db.insert(items).values(rows)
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
  const t = readTraveler(b)
  if (!t) return c.json({ error: 'Give the traveler a name.' }, 400)
  const existing = await db.select().from(travelers).where(eq(travelers.trip_id, id))
  if (existing.length >= MAX_TRAVELERS) return c.json({ error: `A trip can have up to ${MAX_TRAVELERS} travelers.` }, 400)
  const row = { id: uid(), trip_id: id, position: Math.max(-1, ...existing.map((e) => e.position)) + 1, ...t }
  await db.insert(travelers).values(row)
  const starter: Starter = STARTERS.includes(b.starter as Starter) ? (b.starter as Starter) : 'empty'
  const [trip] = await db.select().from(trips).where(eq(trips.id, id))
  const rows = starterRows(id, trip?.start_date ?? '', row, starter)
  if (rows.length) await db.insert(items).values(rows)
  await log(db, id, (c.get('memberName') ?? 'Someone'), 'added', t.name, 'edit')
  return c.json(await bundle(db, id, c.get('userId')))
})

// Edit a traveler's profile. Only fields that are sent change; null clears age or birth date.
tripRoutes.patch('/trips/:id/travelers/:travelerId', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const tid = c.req.param('travelerId')
  const b = await c.req.json<Record<string, unknown>>()
  const [t] = await db.select().from(travelers).where(and(eq(travelers.id, tid), eq(travelers.trip_id, id)))
  if (!t) return c.json({ error: 'That person is not on this trip.' }, 404)
  const patch: Partial<typeof travelers.$inferInsert> = {}
  if ('name' in b) {
    const name = clean(b.name, 30)
    if (!name) return c.json({ error: 'Give the traveler a name.' }, 400)
    patch.name = name
  }
  if ('kind' in b) patch.kind = readKind(b.kind)
  if ('age' in b) patch.age = readAge(b.age)
  if ('birthDate' in b) patch.birth_date = readBirth(b.birthDate)
  if (Object.keys(patch).length) await db.update(travelers).set(patch).where(eq(travelers.id, tid))
  const starter: Starter = STARTERS.includes(b.starter as Starter) ? (b.starter as Starter) : 'empty'
  if (starter !== 'empty') {
    // Adds only what this person doesn't already have on their list.
    const [trip] = await db.select().from(trips).where(eq(trips.id, id))
    const have = new Set((await db.select().from(items).where(and(eq(items.trip_id, id), eq(items.traveler_id, tid)))).map((i) => i.name.trim().toLowerCase()))
    const rows = starterRows(id, trip?.start_date ?? '', { ...t, ...patch }, starter).filter((r) => !have.has(r.name.toLowerCase()))
    if (rows.length) await db.insert(items).values(rows)
  }
  if (Object.keys(patch).length || starter !== 'empty') await log(db, id, (c.get('memberName') ?? 'Someone'), 'updated', patch.name ?? t.name, 'edit')
  return c.json(await bundle(db, id, c.get('userId')))
})

// Remove a traveler and their own packing list. Things they were handling go back to "no one yet".
tripRoutes.delete('/trips/:id/travelers/:travelerId', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const tid = c.req.param('travelerId')
  const [t] = await db.select().from(travelers).where(and(eq(travelers.id, tid), eq(travelers.trip_id, id)))
  if (!t) return c.json({ error: 'That person is not on this trip.' }, 404)
  const count = (await db.select().from(travelers).where(eq(travelers.trip_id, id))).length
  if (count <= 1) return c.json({ error: 'A trip needs at least one traveler.' }, 400)
  await db.delete(items).where(and(eq(items.trip_id, id), eq(items.traveler_id, tid)))
  await db.update(items).set({ responsible_id: null }).where(and(eq(items.trip_id, id), eq(items.responsible_id, tid)))
  await db.update(tripTasks).set({ responsible_id: null }).where(and(eq(tripTasks.trip_id, id), eq(tripTasks.responsible_id, tid)))
  await db.update(tripMembers).set({ traveler_id: null }).where(and(eq(tripMembers.trip_id, id), eq(tripMembers.traveler_id, tid)))
  await db.delete(travelers).where(eq(travelers.id, tid))
  await log(db, id, (c.get('memberName') ?? 'Someone'), 'removed', t.name, 'edit')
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

// ---- Travel Wallet. Membership is checked by the /trips/:id/* middleware above, so only signed-in
// family members of this trip reach these routes. Companions use /shared/*, which never reads documents.

const ymd = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null)
const stripControls = (v: string) => v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
const text = (v: unknown, max: number) => (typeof v === 'string' ? stripControls(v.normalize('NFC')).trim().slice(0, max) : '')

/** A web address people can safely open: http or https, a real host, no embedded password. */
function safeUrl(v: unknown): { ok: true; url: string } | { ok: false; error: string } {
  const raw = text(v, 2000)
  if (!raw) return { ok: false, error: 'Paste the link, starting with https://' }
  let u: URL
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`)
  } catch {
    return { ok: false, error: 'That doesn’t look like a web link. Check it and paste it again.' }
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return { ok: false, error: 'Only web links (https:// or http://) can be saved.' }
  if (u.username || u.password) return { ok: false, error: 'That link has a password inside it. Save the plain link instead.' }
  if (!u.hostname || (!u.hostname.includes('.') && u.hostname !== 'localhost')) return { ok: false, error: 'That link is missing its website name.' }
  return { ok: true, url: u.toString() }
}

type EntryFields = Partial<typeof documents.$inferInsert>

/** Validates the fields of a link, address or note (and the shared ones of a file). */
function readEntry(b: Record<string, unknown>, type: string, partial: boolean): { ok: true; row: EntryFields } | { ok: false; error: string } {
  const row: EntryFields = {}
  if (!partial || b.title !== undefined) {
    const title = text(b.title, 80)
    if (!title) return { ok: false, error: 'Give it a title.' }
    row.title = title
  }
  if (!partial || b.kind !== undefined) row.kind = DOC_KINDS.includes(b.kind as never) ? String(b.kind) : type === 'address' ? 'address' : 'other'
  if (!partial || b.notes !== undefined) row.notes = text(b.notes, 2000)
  if (!partial || b.date !== undefined) {
    if (b.date && !ymd(b.date)) return { ok: false, error: 'Pick a valid date.' }
    row.entry_date = ymd(b.date)
  }
  if (type === 'link' && (!partial || b.url !== undefined)) {
    const u = safeUrl(b.url)
    if (!u.ok) return u
    row.url = u.url
  }
  if (type === 'address') {
    if (!partial || b.address !== undefined) {
      const addr = text(b.address, 400)
      if (!addr) return { ok: false, error: 'Type the address.' }
      row.address = addr
    }
    if (!partial || b.mapUrl !== undefined) {
      if (b.mapUrl) {
        const u = safeUrl(b.mapUrl)
        if (!u.ok) return { ok: false, error: `Map link: ${u.error}` }
        row.map_url = u.url
      } else row.map_url = null
    }
    if (!partial || b.lat !== undefined || b.lng !== undefined) {
      const has = b.lat !== undefined && b.lat !== null && b.lat !== '' && b.lng !== undefined && b.lng !== null && b.lng !== ''
      const lat = Number(b.lat), lng = Number(b.lng)
      if (has && (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)) {
        return { ok: false, error: 'Those coordinates aren’t valid. Use latitude, longitude like 50.087, 14.421.' }
      }
      row.lat = has ? lat : null
      row.lng = has ? lng : null
    }
  }
  return { ok: true, row }
}

/** The one line older screens show under the title. */
function summaryOf(r: { entry_type?: string | null; url?: string | null; address?: string | null; notes?: string | null; entry_date?: string | null }) {
  const bits: string[] = []
  if (r.entry_date) bits.push(r.entry_date)
  if (r.entry_type === 'link' && r.url) { try { bits.push(new URL(r.url).hostname.replace(/^www\./, '')) } catch {} }
  if (r.entry_type === 'address' && r.address) bits.push(r.address.split('\n')[0]!)
  if (!bits.length && r.notes) bits.push(r.notes.split('\n')[0]!)
  return bits.join(' · ').slice(0, 120)
}

// Save a link, an address or a note (or booking details with no file, from older app builds).
tripRoutes.post('/trips/:id/documents', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>))
  const type = ENTRY_TYPES.includes(b.type as never) && b.type !== 'file' ? String(b.type) : 'note'
  // Older builds send { kind, title, details }: details become the note.
  if (b.type === undefined && b.notes === undefined && typeof b.details === 'string') b.notes = b.details
  const parsed = readEntry(b, type, false)
  if (!parsed.ok) return c.json({ error: parsed.error }, 400)
  const row = { ...parsed.row, entry_type: type }
  const summary = summaryOf(row)
  await db.insert(documents).values({
    ...row, id: uid(), trip_id: id, kind: row.kind!, title: row.title!, subtitle: summary, lines: summary ? [summary] : [],
  })
  await log(db, id, (c.get('memberName') ?? 'Someone'), 'added', `“${row.title}”`, 'edit')
  return c.json(await bundle(db, id, c.get('userId')))
})

/**
 * Upload a file into the trip's private storage (Explore or trial only). Two ways in:
 * - raw bytes (application/octet-stream) with the details in an X-Upload-Meta header, which is
 *   what the app sends now, so nothing between the picker and here can change the bytes;
 * - multipart form data with a `file` part, which installed builds from before this change send.
 * Either way the bytes decide what the file is; the declared type is only logged.
 */
tripRoutes.post('/trips/:id/documents/upload', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const [trip] = await db.select().from(trips).where(eq(trips.id, id))
  if (!accessOf(trip).canUpload) {
    return c.json({ error: 'Uploading files is part of Explore. Your trip is on Pack, and the files already in the wallet are kept.' }, 402)
  }
  const maxBytes = MAX_UPLOAD_MB * 1024 * 1024
  const tooBig = `That file is over ${MAX_UPLOAD_MB} MB. Try a smaller copy, or save just the pages you need as a PDF.`
  const length = Number(c.req.header('content-length') ?? 0)
  if (length > maxBytes + 64 * 1024) return c.json({ error: tooBig, reason: 'too-big' }, 413)

  let bytes: Uint8Array
  let meta: Record<string, unknown> = {}
  let declared = ''
  const ctype = (c.req.header('content-type') ?? '').toLowerCase()
  if (ctype.startsWith('multipart/form-data')) {
    const form = await c.req.formData().catch(() => null)
    const file = form?.get('file')
    if (!form || !file || typeof file === 'string') return c.json({ error: 'Choose a file to upload.', reason: 'no-file' }, 400)
    const blob = file as unknown as File
    declared = blob.type || ''
    bytes = new Uint8Array(await blob.arrayBuffer())
    for (const k of ['kind', 'title', 'details', 'notes', 'date', 'fileName', 'mime']) {
      const v = form.get(k)
      if (typeof v === 'string') meta[k] = v
    }
    if (!meta.fileName) meta.fileName = blob.name
  } else {
    try {
      meta = JSON.parse(decodeURIComponent(c.req.header('x-upload-meta') ?? '%7B%7D')) as Record<string, unknown>
    } catch {
      return c.json({ error: 'The upload was incomplete. Try again.', reason: 'bad-meta' }, 400)
    }
    declared = String(meta.mime ?? ctype)
    bytes = new Uint8Array(await c.req.arrayBuffer())
  }
  if (bytes.length > maxBytes) return c.json({ error: tooBig, reason: 'too-big' }, 413)
  const declaredSize = Number(meta.size)
  if (Number.isFinite(declaredSize) && declaredSize > 0 && declaredSize !== bytes.length) {
    console.warn('wallet upload size mismatch', { declaredSize, got: bytes.length })
    return c.json({ error: 'Only part of the file arrived. Check your connection and try again.', reason: 'truncated' }, 400)
  }

  const rawName = typeof meta.fileName === 'string' ? meta.fileName : ''
  const verdict = inspectUpload(bytes, rawName)
  if (!verdict.ok) {
    // Enough to diagnose a refusal from the logs without keeping anything of the file.
    console.warn('wallet upload refused', { reason: verdict.reason, declared, size: bytes.length, head: headHex(bytes), ext: /\.[^.]{1,5}$/.exec(rawName)?.[0] ?? '' })
    return c.json({ error: verdict.error, reason: verdict.reason }, 400)
  }
  const found = verdict.file
  if (meta.notes === undefined && typeof meta.details === 'string') meta.notes = meta.details
  const parsed = readEntry({ ...meta, title: text(meta.title, 80) || rawName.replace(/\.[^.]+$/, '') || 'Document' }, 'file', false)
  if (!parsed.ok) return c.json({ error: parsed.error }, 400)
  const docId = uid()
  const key = `trips/${id}/docs/${docId}`
  const name = cleanFileName(rawName, parsed.row.title!, found.ext)
  await new Storage(c.env).put('storage', key, bytes, { httpMetadata: { contentType: found.mime } })
  const row = { ...parsed.row, entry_type: 'file' }
  const summary = summaryOf(row)
  await db.insert(documents).values({
    ...row, id: docId, trip_id: id, kind: row.kind!, title: row.title!, subtitle: summary, lines: summary ? [summary] : [],
    file_name: name, file_size: formatSize(bytes.length), mime: found.mime, storage_key: key,
  })
  await log(db, id, (c.get('memberName') ?? 'Someone'), 'uploaded', `“${row.title}”`, 'edit')
  return c.json(await bundle(db, id, c.get('userId')))
})

// The file itself, only for signed-in trip members (membership is checked above). Never cached,
// never a public link: the app downloads it with the member's token into a temporary copy.
tripRoutes.get('/trips/:id/documents/:docId/file', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const [d] = await db.select().from(documents).where(and(eq(documents.id, c.req.param('docId')), eq(documents.trip_id, id)))
  if (!d?.storage_key) return c.json({ error: 'not_found' }, 404)
  const obj = await new Storage(c.env).get('storage', d.storage_key)
  if (!obj) return c.json({ error: 'not_found' }, 404)
  const full = d.file_name ?? 'document'
  const ext = full.includes('.') ? full.split('.').pop()! : 'bin'
  const asciiBase = full.replace(/\.[^.]+$/, '').normalize('NFKD').replace(/[^\x20-\x7e]+/g, '').replace(/["\\;]+/g, '_').trim()
  const ascii = `${asciiBase || 'document'}.${ext.replace(/[^\w]/g, '') || 'bin'}`
  return new Response(obj.body as unknown as ReadableStream, {
    headers: {
      'Content-Type': d.mime ?? obj.httpMetadata?.contentType ?? 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(full)}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
})

// Star, or edit the entry's details. The stored file itself never changes; renaming changes the
// name it downloads with.
tripRoutes.patch('/trips/:id/documents/:docId', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>))
  const [d] = await db.select().from(documents).where(and(eq(documents.id, c.req.param('docId')), eq(documents.trip_id, id)))
  if (!d) return c.json({ error: 'That entry was removed.' }, 404)
  const patch: EntryFields = {}
  if (typeof b.starred === 'boolean') patch.starred = b.starred
  const editing = ['title', 'kind', 'notes', 'date', 'url', 'address', 'mapUrl', 'lat', 'lng', 'fileName'].some((k) => b[k] !== undefined)
  if (editing) {
    const parsed = readEntry(b, d.entry_type, true)
    if (!parsed.ok) return c.json({ error: parsed.error }, 400)
    Object.assign(patch, parsed.row)
    if (b.fileName !== undefined && d.storage_key) {
      const ext = (d.file_name ?? '').split('.').pop() ?? Object.values(FORMATS).find((f) => f.mime === d.mime)?.ext ?? 'pdf'
      const base = text(b.fileName, 110).replace(/\.[^.]{1,5}$/, '')
      patch.file_name = cleanFileName(base ? `${base}.${ext}` : '', d.title, ext)
    }
    // Edited entries get a fresh summary line; untouched older rows keep their original details.
    const next = { ...d, ...patch }
    if (next.notes !== d.notes || next.url !== d.url || next.address !== d.address || next.entry_date !== d.entry_date) {
      const summary = summaryOf(next)
      patch.subtitle = summary
      patch.lines = summary ? [summary] : []
    }
  }
  if (Object.keys(patch).length) {
    await db.update(documents).set(patch).where(and(eq(documents.id, d.id), eq(documents.trip_id, id)))
    if (editing) await log(db, id, (c.get('memberName') ?? 'Someone'), 'edited', `“${patch.title ?? d.title}”`, 'edit')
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
    // A to-do that pointed at it keeps its status; only the link goes.
    await db.update(tripTasks).set({ link: '' }).where(and(eq(tripTasks.trip_id, id), eq(tripTasks.link, `doc:${d.id}`)))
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

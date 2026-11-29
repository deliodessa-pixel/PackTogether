import { Hono } from 'hono'
import { and, asc, desc, eq } from 'drizzle-orm'
import type { HonoEnv } from '../env'
import { authMiddleware } from '../middleware/auth'
import { createDb, schema, type DB } from '../db/client'

const { trips, tripMembers, travelers, items, documents, activity } = schema

const CATEGORIES = ['clothes', 'toiletries', 'medicine', 'documents'] as const
const STATUSES = ['packed', 'need', 'not_ready', 'bought'] as const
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
  return {
    trip,
    me: userId,
    members: members.map((m) => ({ userId: m.user_id, name: m.display_name, lastSeen: m.last_seen })),
    travelers: people,
    items: its,
    documents: docs,
    activity: acts,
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
      .map(([p, category, name, qty, status]) => ({ id: uid(), trip_id: id, traveler_id: people[p]!.id, category, name, qty, status }))
    if (rows.length) await db.insert(items).values(rows)
    await db.insert(documents).values([
      { id: uid(), trip_id: id, kind: 'flight', title: 'Flights', subtitle: 'Dec 3 · Outgoing  |  Dec 10 · Return', lines: ['Outbound: Dec 3, 2026 (evening)', 'Return: Dec 10, 2026 (late)'], file_name: 'Flight_Confirmations.pdf', file_size: '2.4 MB' },
      { id: uid(), trip_id: id, kind: 'hotel', title: 'Prague Hotel', subtitle: 'Dec 3 – 6 · Hotel in Prague', lines: ['Dec 3 – 6, 2026 · Prague'], file_name: 'Prague_Hotel_Confirmation.pdf', file_size: '1.1 MB', image: 'prague' },
      { id: uid(), trip_id: id, kind: 'hotel', title: 'Windsor Resort', subtitle: 'Dec 6 – 8 · Špindlerův Mlýn', lines: ['Dec 6 – 8, 2026 · Špindlerův Mlýn'], file_name: 'Windsor_Confirmation.pdf', file_size: '1.3 MB', image: 'windsor', starred: true },
      { id: uid(), trip_id: id, kind: 'insurance', title: 'Travel Insurance', subtitle: 'Travel Insurance – Family (4)', lines: ['Family of 4 · Dec 3 – 11, 2026'], file_name: 'Insurance_Policy.pdf', file_size: '1.9 MB' },
    ])
  }
  await log(db, id, me, 'started', 'the trip', 'edit')
  return c.json(await bundle(db, id, userId))
})

tripRoutes.post('/trips/join', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const userId = c.get('userId')
  const body = await c.req.json<Record<string, unknown>>()
  const code = clean(body.code, 12).toUpperCase()
  const [trip] = await db.select().from(trips).where(eq(trips.invite_code, code)).limit(1)
  if (!trip) return c.json({ error: 'No trip has that code. Check it with whoever invited you.' }, 404)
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
  const status = STATUSES.includes(b.status as never) ? String(b.status) : 'not_ready'
  const qty = Math.max(1, Math.min(99, Number(b.qty) || 1))
  if (!name || !travelerId) return c.json({ error: 'Name the item and pick who it is for.' }, 400)
  const [t] = await db.select().from(travelers).where(and(eq(travelers.id, travelerId), eq(travelers.trip_id, id)))
  if (!t) return c.json({ error: 'That traveler is not on this trip.' }, 400)
  await db.insert(items).values({ id: uid(), trip_id: id, traveler_id: travelerId, category, name, qty, status })
  await log(db, id, (c.get('memberName') ?? 'Someone'), status === 'need' ? 'added to buy' : 'added', `${name} – ${t.name}`, status === 'need' ? 'buy' : 'edit')
  return c.json(await bundle(db, id, c.get('userId')))
})

tripRoutes.patch('/trips/:id/items/:itemId', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param('id')
  const itemId = c.req.param('itemId')
  const b = await c.req.json<Record<string, unknown>>()
  const [it] = await db.select().from(items).where(and(eq(items.id, itemId), eq(items.trip_id, id)))
  if (!it) return c.json({ error: 'not_found' }, 404)
  const patch: Partial<typeof items.$inferInsert> = { updated_at: new Date() }
  if (STATUSES.includes(b.status as never)) patch.status = String(b.status)
  if (b.qty !== undefined) patch.qty = Math.max(1, Math.min(99, Number(b.qty) || 1))
  if (clean(b.name, 80)) patch.name = clean(b.name, 80)
  await db.update(items).set(patch).where(eq(items.id, itemId))
  if (patch.status && patch.status !== it.status) {
    const [t] = await db.select().from(travelers).where(eq(travelers.id, it.traveler_id))
    const subject = `${it.name} – ${t?.name ?? ''}`
    const verb = patch.status === 'packed' ? 'packed' : patch.status === 'bought' ? 'marked as Bought' : patch.status === 'need' ? 'added to buy' : 'unpacked'
    await log(db, id, (c.get('memberName') ?? 'Someone'), verb, subject, patch.status === 'need' ? 'buy' : patch.status === 'not_ready' ? 'edit' : 'check')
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
    await db.delete(documents).where(eq(documents.id, d.id))
    await log(db, id, (c.get('memberName') ?? 'Someone'), 'removed', `“${d.title}”`, 'edit')
  }
  return c.json(await bundle(db, id, c.get('userId')))
})


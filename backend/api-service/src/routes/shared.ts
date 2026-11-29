import { Hono, type Context } from 'hono'
import { and, asc, desc, eq, gt, inArray, isNull, lt, sql } from 'drizzle-orm'
import type { HonoEnv } from '../env'
import { authMiddleware } from '../middleware/auth'
import { createDb, schema, type DB } from '../db/client'
import { KV } from '../platform/kv'

/**
 * Selective Sharing: Travel Companions.
 *
 * Companions live in trip_companions, never in trip_members, so every /trips/:id/* route
 * (packing, shopping, documents, files, activity, imports) refuses them by construction.
 * Everything a companion can reach is under /shared-trips, and every one of those routes
 * goes through accessFor(), which is re-read from the database on every request, so a
 * revocation or a section change applies to the very next call.
 */

const { trips, tripMembers, shareInvites, tripCompanions, itineraryEntries, sharedItems, activity } = schema

export const SECTIONS = ['itinerary', 'equipment', 'food'] as const
export type Section = (typeof SECTIONS)[number]
const PERMISSIONS = ['edit', 'view'] as const
const SHOPPING = ['none', 'need', 'bought'] as const

const uid = () => crypto.randomUUID()
const clean = (v: unknown, max = 120) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

// 12 characters from a 32-letter alphabet: 60 random bits, unbiased (256 % 32 === 0).
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function newToken() {
  let out = ''
  for (const b of crypto.getRandomValues(new Uint8Array(12))) out += ALPHABET[b % 32]
  return `${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8)}`
}
/** Accepts the code with or without dashes, any case. */
const normalizeToken = (v: unknown) => clean(v, 40).toUpperCase().replace(/[^A-Z0-9]/g, '')
async function hashToken(normalized: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`packtogether-share:${normalized}`))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const readSections = (v: unknown): Section[] | null => {
  if (!Array.isArray(v)) return null
  const out = [...new Set(v.map(String))]
  if (!out.length || out.some((s) => !SECTIONS.includes(s as Section))) return null
  return out as Section[]
}
const asSections = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is Section => SECTIONS.includes(s as Section)) : [])

// ---- Rate limiting (failed code attempts, per account and per hour) ----
const MAX_FAILED_PER_HOUR = 8
const hourKey = (scope: string, userId: string) => `rl:${scope}:${userId}:${Math.floor(Date.now() / 3600000)}`
export async function tooManyAttempts(db: DB, scope: string, userId: string) {
  const n = await new KV(db).get<number>(hourKey(scope, userId))
  return (n ?? 0) >= MAX_FAILED_PER_HOUR
}
export async function noteFailedAttempt(db: DB, scope: string, userId: string) {
  const kv = new KV(db)
  const key = hourKey(scope, userId)
  const n = await kv.increment(key)
  await kv.set(key, n, { ttlSeconds: 3600 })
}

// ---- The one place access is decided ----
export type Access =
  | { role: 'family'; tripId: string; sections: Section[]; canEdit: true; canManage: boolean; name: string }
  | { role: 'companion'; tripId: string; sections: Section[]; canEdit: boolean; canManage: false; name: string; companionId: string; inviteId: string }

export async function accessFor(db: DB, tripId: string, userId: string): Promise<Access | null> {
  const [m] = await db.select().from(tripMembers).where(and(eq(tripMembers.trip_id, tripId), eq(tripMembers.user_id, userId))).limit(1)
  if (m) {
    const [t] = await db.select({ created_by: trips.created_by }).from(trips).where(eq(trips.id, tripId))
    return { role: 'family', tripId, sections: [...SECTIONS], canEdit: true, canManage: t?.created_by === userId, name: m.display_name }
  }
  const [cp] = await db.select().from(tripCompanions).where(and(eq(tripCompanions.trip_id, tripId), eq(tripCompanions.user_id, userId))).limit(1)
  if (!cp) return null
  return {
    role: 'companion', tripId, sections: asSections(cp.sections), canEdit: cp.permission === 'edit', canManage: false,
    name: cp.display_name, companionId: cp.id, inviteId: cp.invite_id,
  }
}

// Only these fields ever leave the server for the shared sections.
const pubEntry = (e: typeof itineraryEntries.$inferSelect, family: boolean) => ({
  id: e.id, title: e.title, day: e.day, time: e.time, place: e.place, notes: e.notes,
  updated_by: e.updated_by, updated_at: e.updated_at, ...(family ? { family_only: e.family_only } : {}),
})
const pubItem = (i: typeof sharedItems.$inferSelect) => ({
  id: i.id, section: i.section, name: i.name, qty: i.qty, notes: i.notes, responsible: i.responsible,
  packed: i.packed, shopping: i.shopping, updated_by: i.updated_by, updated_at: i.updated_at,
})

/** The shared workspace, holding only the sections this account may see. Never the family bundle. */
async function sharedView(db: DB, a: Access) {
  const [trip] = await db.select({ id: trips.id, name: trips.name, start_date: trips.start_date, end_date: trips.end_date }).from(trips).where(eq(trips.id, a.tripId))
  const has = (s: Section) => a.sections.includes(s)
  const family = a.role === 'family'
  const [entries, list, invites, people] = await Promise.all([
    has('itinerary')
      ? db.select().from(itineraryEntries).where(family ? eq(itineraryEntries.trip_id, a.tripId) : and(eq(itineraryEntries.trip_id, a.tripId), eq(itineraryEntries.family_only, false))).orderBy(asc(itineraryEntries.day), asc(itineraryEntries.time), asc(itineraryEntries.created_at))
      : Promise.resolve([]),
    has('equipment') || has('food')
      ? db.select().from(sharedItems).where(and(eq(sharedItems.trip_id, a.tripId), inArray(sharedItems.section, a.sections.filter((s) => s !== 'itinerary')))).orderBy(asc(sharedItems.created_at))
      : Promise.resolve([]),
    db.select({ id: shareInvites.id, label: shareInvites.label, host_label: shareInvites.host_label }).from(shareInvites).where(eq(shareInvites.trip_id, a.tripId)).orderBy(desc(shareInvites.created_at)),
    db.select({ invite_id: tripCompanions.invite_id }).from(tripCompanions).where(eq(tripCompanions.trip_id, a.tripId)),
  ])
  if (a.role === 'companion') {
    await db.update(tripCompanions).set({ last_seen: new Date() }).where(eq(tripCompanions.id, a.companionId))
  }
  const mine = a.role === 'companion' ? invites.find((i) => i.id === a.inviteId) : undefined
  const host = (mine?.host_label || invites[0]?.host_label || 'Host family').trim()
  // Groups that actually joined: used for "who brings it" chips. Group names only, never accounts.
  const joined = new Set(people.map((p) => p.invite_id))
  const groups = [...new Set(invites.filter((i) => joined.has(i.id) && i.label).map((i) => i.label))]
  return {
    role: a.role,
    trip,
    me: { name: a.name, group: a.role === 'companion' ? mine?.label || a.name : host },
    host,
    groups,
    sections: a.sections,
    canEdit: a.canEdit,
    canManage: a.canManage,
    itinerary: has('itinerary') ? entries.map((e) => pubEntry(e, family)) : undefined,
    equipment: has('equipment') ? list.filter((i) => i.section === 'equipment').map(pubItem) : undefined,
    food: has('food') ? list.filter((i) => i.section === 'food').map(pubItem) : undefined,
  }
}

/** Records shared-section changes in the host family's own activity feed (never shown to companions). */
async function logShared(db: DB, a: Access, verb: string, subject: string, kind = 'edit') {
  await db.insert(activity).values({ trip_id: a.tripId, actor: a.name, verb, subject: `${subject} (shared)`, kind })
}

export const sharedRoutes = new Hono<HonoEnv>()
sharedRoutes.use('/shared-trips', authMiddleware)
sharedRoutes.use('/shared-trips/*', authMiddleware)

// Trips other families shared with me.
sharedRoutes.get('/shared-trips', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const rows = await db
    .select({ tripId: tripCompanions.trip_id, sections: tripCompanions.sections, permission: tripCompanions.permission, name: trips.name, start: trips.start_date, end: trips.end_date, host: shareInvites.host_label, group: shareInvites.label })
    .from(tripCompanions)
    .innerJoin(trips, eq(trips.id, tripCompanions.trip_id))
    .leftJoin(shareInvites, eq(shareInvites.id, tripCompanions.invite_id))
    .where(eq(tripCompanions.user_id, c.get('userId')))
    .orderBy(desc(tripCompanions.joined_at))
  return c.json({ trips: rows.map((r) => ({ ...r, sections: asSections(r.sections), host: r.host || 'Host family' })) })
})

/** Finds a usable invite by code, or explains why not. Counts failures toward the rate limit. */
async function findInvite(c: Context<HonoEnv>, db: DB) {
  const userId = c.get('userId')
  if (await tooManyAttempts(db, 'share', userId)) {
    return { error: c.json({ error: 'Too many tries. Wait an hour and try the code again.' }, 429) }
  }
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>))
  const code = normalizeToken(b.code)
  const [inv] = code.length === 12 ? await db.select().from(shareInvites).where(eq(shareInvites.token_hash, await hashToken(code))).limit(1) : []
  const usable = inv && !inv.revoked_at && new Date(inv.expires_at).getTime() > Date.now()
  if (!inv || !usable) {
    await noteFailedAttempt(db, 'share', userId)
    const msg = !inv
      ? 'That invite code doesn’t work. Check it with whoever invited you.'
      : inv.revoked_at ? 'This invite was cancelled. Ask for a new one.' : 'This invite has expired. Ask for a new one.'
    return { error: c.json({ error: msg }, 404) }
  }
  return { inv, body: b }
}

// What an invite would give, shown before joining. Reveals only the trip name, dates and sections.
sharedRoutes.post('/shared-trips/preview', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const r = await findInvite(c, db)
  if (r.error) return r.error
  const [trip] = await db.select({ name: trips.name, start: trips.start_date, end: trips.end_date }).from(trips).where(eq(trips.id, r.inv.trip_id))
  return c.json({ trip, host: r.inv.host_label || 'Host family', group: r.inv.label, sections: asSections(r.inv.sections), permission: r.inv.permission, full: r.inv.uses >= r.inv.max_uses })
})

sharedRoutes.post('/shared-trips/accept', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const userId = c.get('userId')
  const r = await findInvite(c, db)
  if (r.error) return r.error
  const { inv, body } = r
  // Family members already have the whole trip; joining as a companion would only confuse things.
  const [fam] = await db.select().from(tripMembers).where(and(eq(tripMembers.trip_id, inv.trip_id), eq(tripMembers.user_id, userId))).limit(1)
  if (fam) return c.json({ error: 'You’re already part of this family’s trip.' }, 409)
  const [existing] = await db.select().from(tripCompanions).where(and(eq(tripCompanions.trip_id, inv.trip_id), eq(tripCompanions.user_id, userId))).limit(1)
  if (!existing) {
    // Claim one use atomically, so two people can't both take the last place.
    const claimed = await db.update(shareInvites).set({ uses: sql`${shareInvites.uses} + 1` })
      .where(and(eq(shareInvites.id, inv.id), isNull(shareInvites.revoked_at), gt(shareInvites.expires_at, new Date()), lt(shareInvites.uses, shareInvites.max_uses)))
      .returning({ id: shareInvites.id })
    if (!claimed.length) return c.json({ error: 'This invite has already been used by everyone it was for. Ask for a new one.' }, 410)
    const name = clean(body.displayName, 40) || 'Companion'
    await db.insert(tripCompanions).values({ id: uid(), trip_id: inv.trip_id, user_id: userId, display_name: name, invite_id: inv.id, sections: asSections(inv.sections), permission: inv.permission })
    await db.insert(activity).values({ trip_id: inv.trip_id, actor: name, verb: 'joined the shared plan', subject: inv.label ? `with ${inv.label}` : '', kind: 'edit' })
  }
  const a = await accessFor(db, inv.trip_id, userId)
  return c.json(await sharedView(db, a!))
})

// Every route below needs live access to this trip. A family member or a current companion only.
sharedRoutes.use('/shared-trips/:id/*', async (c, next) => {
  const db = createDb(c.env.DATABASE_URL)
  const a = await accessFor(db, c.req.param('id'), c.get('userId'))
  if (!a) return c.json({ error: 'no_access' }, 403)
  c.set('sharedAccess', a)
  await next()
})
const access = (c: Context<HonoEnv>) => c.get('sharedAccess') as Access

sharedRoutes.get('/shared-trips/:id/view', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  return c.json(await sharedView(db, access(c)))
})

// A companion can leave on their own.
sharedRoutes.post('/shared-trips/:id/leave', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const a = access(c)
  if (a.role !== 'companion') return c.json({ error: 'Family members leave from the Family tab.' }, 400)
  await db.delete(tripCompanions).where(eq(tripCompanions.id, a.companionId))
  return c.json({ ok: true })
})

/** Section + edit permission gate. Returns an error response, or null when allowed. */
function gate(c: Context<HonoEnv>, section: string, write: boolean) {
  const a = access(c)
  if (!SECTIONS.includes(section as Section) || !a.sections.includes(section as Section)) return c.json({ error: 'not_shared' }, 403)
  if (write && !a.canEdit) return c.json({ error: 'You can view this plan but not change it.' }, 403)
  return null
}

const readShopping = (v: unknown) => (SHOPPING.includes(v as never) ? String(v) : undefined)

// ---- Itinerary ----
sharedRoutes.post('/shared-trips/:id/itinerary', async (c) => {
  const denied = gate(c, 'itinerary', true)
  if (denied) return denied
  const db = createDb(c.env.DATABASE_URL)
  const a = access(c)
  const b = await c.req.json<Record<string, unknown>>()
  const title = clean(b.title, 80)
  if (!title) return c.json({ error: 'Give the plan a title.' }, 400)
  await db.insert(itineraryEntries).values({
    id: uid(), trip_id: a.tripId, title, day: clean(b.day, 10), time: clean(b.time, 5), place: clean(b.place, 80), notes: clean(b.notes, 300),
    // Only the family can keep an entry to itself.
    family_only: a.role === 'family' && b.familyOnly === true, updated_by: a.name,
  })
  await logShared(db, a, 'added to the plan', title)
  return c.json(await sharedView(db, a))
})

sharedRoutes.patch('/shared-trips/:id/itinerary/:entryId', async (c) => {
  const denied = gate(c, 'itinerary', true)
  if (denied) return denied
  const db = createDb(c.env.DATABASE_URL)
  const a = access(c)
  const where = a.role === 'family'
    ? and(eq(itineraryEntries.id, c.req.param('entryId')), eq(itineraryEntries.trip_id, a.tripId))
    : and(eq(itineraryEntries.id, c.req.param('entryId')), eq(itineraryEntries.trip_id, a.tripId), eq(itineraryEntries.family_only, false))
  const [e] = await db.select().from(itineraryEntries).where(where)
  if (!e) return c.json({ error: 'Someone removed this from the plan.' }, 404)
  const b = await c.req.json<Record<string, unknown>>()
  const patch: Partial<typeof itineraryEntries.$inferInsert> = { updated_by: a.name, updated_at: new Date() }
  if (clean(b.title, 80)) patch.title = clean(b.title, 80)
  for (const [k, max] of [['day', 10], ['time', 5], ['place', 80], ['notes', 300]] as const) if (typeof b[k] === 'string') patch[k] = clean(b[k], max)
  if (a.role === 'family' && typeof b.familyOnly === 'boolean') patch.family_only = b.familyOnly
  await db.update(itineraryEntries).set(patch).where(eq(itineraryEntries.id, e.id))
  return c.json(await sharedView(db, a))
})

sharedRoutes.delete('/shared-trips/:id/itinerary/:entryId', async (c) => {
  const denied = gate(c, 'itinerary', true)
  if (denied) return denied
  const db = createDb(c.env.DATABASE_URL)
  const a = access(c)
  const where = a.role === 'family'
    ? and(eq(itineraryEntries.id, c.req.param('entryId')), eq(itineraryEntries.trip_id, a.tripId))
    : and(eq(itineraryEntries.id, c.req.param('entryId')), eq(itineraryEntries.trip_id, a.tripId), eq(itineraryEntries.family_only, false))
  const gone = await db.delete(itineraryEntries).where(where).returning({ title: itineraryEntries.title })
  if (gone[0]) await logShared(db, a, 'removed from the plan', gone[0].title)
  return c.json(await sharedView(db, a))
})

// ---- Equipment and food (same shape, different section) ----
for (const section of ['equipment', 'food'] as const) {
  sharedRoutes.post(`/shared-trips/:id/${section}`, async (c) => {
    const denied = gate(c, section, true)
    if (denied) return denied
    const db = createDb(c.env.DATABASE_URL)
    const a = access(c)
    const b = await c.req.json<Record<string, unknown>>()
    const name = clean(b.name, 80)
    if (!name) return c.json({ error: 'Name the item.' }, 400)
    await db.insert(sharedItems).values({
      id: uid(), trip_id: a.tripId, section, name, qty: Math.max(1, Math.min(999, Number(b.qty) || 1)), notes: clean(b.notes, 300),
      responsible: clean(b.responsible, 40),
      // A new item is never packed. Buying can be flagged as needed, never as done, on creation.
      packed: false, shopping: readShopping(b.shopping) === 'need' ? 'need' : 'none', updated_by: a.name,
    })
    await logShared(db, a, 'added', name)
    return c.json(await sharedView(db, a))
  })

  sharedRoutes.patch(`/shared-trips/:id/${section}/:itemId`, async (c) => {
    const denied = gate(c, section, true)
    if (denied) return denied
    const db = createDb(c.env.DATABASE_URL)
    const a = access(c)
    // Looked up by id AND trip AND section: an id from the private items table, another trip,
    // or the other list never matches.
    const [it] = await db.select().from(sharedItems).where(and(eq(sharedItems.id, c.req.param('itemId')), eq(sharedItems.trip_id, a.tripId), eq(sharedItems.section, section)))
    if (!it) return c.json({ error: 'Someone removed this item.' }, 404)
    const b = await c.req.json<Record<string, unknown>>()
    // Only the fields that were sent change, so two people editing different fields don't clash.
    const patch: Partial<typeof sharedItems.$inferInsert> = { updated_by: a.name, updated_at: new Date() }
    if (clean(b.name, 80)) patch.name = clean(b.name, 80)
    if (b.qty !== undefined) patch.qty = Math.max(1, Math.min(999, Number(b.qty) || 1))
    if (typeof b.notes === 'string') patch.notes = clean(b.notes, 300)
    if (typeof b.responsible === 'string') patch.responsible = clean(b.responsible, 40)
    if (typeof b.packed === 'boolean') patch.packed = b.packed
    const shopping = readShopping(b.shopping)
    if (shopping) patch.shopping = shopping
    await db.update(sharedItems).set(patch).where(eq(sharedItems.id, it.id))
    if (patch.packed !== undefined && patch.packed !== it.packed) await logShared(db, a, patch.packed ? 'packed' : 'unpacked', it.name, patch.packed ? 'check' : 'edit')
    if (shopping && shopping !== it.shopping) await logShared(db, a, shopping === 'bought' ? 'bought' : shopping === 'need' ? 'needs to buy' : 'took off shopping', it.name, shopping === 'bought' ? 'check' : 'buy')
    return c.json(await sharedView(db, a))
  })

  sharedRoutes.delete(`/shared-trips/:id/${section}/:itemId`, async (c) => {
    const denied = gate(c, section, true)
    if (denied) return denied
    const db = createDb(c.env.DATABASE_URL)
    const a = access(c)
    const gone = await db.delete(sharedItems).where(and(eq(sharedItems.id, c.req.param('itemId')), eq(sharedItems.trip_id, a.tripId), eq(sharedItems.section, section))).returning({ name: sharedItems.name })
    if (gone[0]) await logShared(db, a, 'removed', gone[0].name)
    return c.json(await sharedView(db, a))
  })
}

// ---- Managing access (family side). Mounted under /trips/:id/sharing so membership is already checked. ----
export const sharingAdmin = new Hono<HonoEnv>()

async function adminState(db: DB, tripId: string, userId: string) {
  const [trip] = await db.select({ created_by: trips.created_by }).from(trips).where(eq(trips.id, tripId))
  const [invites, companions] = await Promise.all([
    db.select().from(shareInvites).where(eq(shareInvites.trip_id, tripId)).orderBy(desc(shareInvites.created_at)),
    db.select().from(tripCompanions).where(eq(tripCompanions.trip_id, tripId)).orderBy(asc(tripCompanions.joined_at)),
  ])
  const now = Date.now()
  return {
    canManage: trip?.created_by === userId,
    // Token hashes never leave the server.
    invites: invites.map((i) => ({
      id: i.id, label: i.label, hostLabel: i.host_label, sections: asSections(i.sections), permission: i.permission,
      expiresAt: i.expires_at, uses: i.uses, maxUses: i.max_uses, createdAt: i.created_at,
      state: i.revoked_at ? 'revoked' : new Date(i.expires_at).getTime() <= now ? 'expired' : i.uses >= i.max_uses ? 'used' : 'open',
    })),
    companions: companions.map((p) => ({
      id: p.id, name: p.display_name, group: invites.find((i) => i.id === p.invite_id)?.label ?? '', sections: asSections(p.sections),
      permission: p.permission, joinedAt: p.joined_at, lastSeen: p.last_seen,
    })),
  }
}

sharingAdmin.get('/', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  return c.json(await adminState(db, c.req.param('id')!, c.get('userId')))
})

// Only the person who created the trip can invite, change or revoke companions.
sharingAdmin.use('/*', async (c, next) => {
  if (c.req.method === 'GET') return next()
  const db = createDb(c.env.DATABASE_URL)
  const [trip] = await db.select({ created_by: trips.created_by }).from(trips).where(eq(trips.id, c.req.param('id')!))
  if (trip?.created_by !== c.get('userId')) return c.json({ error: 'Only the person who started this trip can change who it’s shared with.' }, 403)
  await next()
})

sharingAdmin.post('/invites', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const tripId = c.req.param('id')!
  const b = await c.req.json<Record<string, unknown>>()
  const sections = readSections(b.sections)
  if (!sections) return c.json({ error: 'Choose what to share: itinerary, shared equipment or food. Nothing else can be shared.' }, 400)
  const permission = PERMISSIONS.includes(b.permission as never) ? String(b.permission) : 'edit'
  const days = [1, 7, 30].includes(Number(b.expiresDays)) ? Number(b.expiresDays) : 7
  const maxUses = Math.max(1, Math.min(10, Number(b.maxUses) || 4))
  const token = newToken()
  const id = uid()
  await db.insert(shareInvites).values({
    id, trip_id: tripId, token_hash: await hashToken(normalizeToken(token)), label: clean(b.label, 40), host_label: clean(b.hostLabel, 40),
    sections, permission, created_by: c.get('userId'), expires_at: new Date(Date.now() + days * 86400000), max_uses: maxUses,
  })
  // The code is returned once, here, and is never stored or logged in readable form.
  return c.json({ code: token, inviteId: id, ...(await adminState(db, tripId, c.get('userId'))) })
})

sharingAdmin.delete('/invites/:inviteId', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const tripId = c.req.param('id')!
  await db.update(shareInvites).set({ revoked_at: new Date() }).where(and(eq(shareInvites.id, c.req.param('inviteId')), eq(shareInvites.trip_id, tripId), isNull(shareInvites.revoked_at)))
  return c.json(await adminState(db, tripId, c.get('userId')))
})

// Change what one companion can see or do. Takes effect on their next request.
sharingAdmin.patch('/companions/:cid', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const tripId = c.req.param('id')!
  const b = await c.req.json<Record<string, unknown>>()
  const patch: Partial<typeof tripCompanions.$inferInsert> = {}
  if ('sections' in b) {
    // An empty list is allowed here: it stops sharing everything without removing the person.
    const s = Array.isArray(b.sections) ? b.sections.map(String) : null
    if (!s || s.some((x) => !SECTIONS.includes(x as Section))) return c.json({ error: 'Only itinerary, shared equipment and food can be shared.' }, 400)
    patch.sections = [...new Set(s)]
  }
  if (PERMISSIONS.includes(b.permission as never)) patch.permission = String(b.permission)
  if (Object.keys(patch).length) {
    await db.update(tripCompanions).set(patch).where(and(eq(tripCompanions.id, c.req.param('cid')), eq(tripCompanions.trip_id, tripId)))
  }
  return c.json(await adminState(db, tripId, c.get('userId')))
})

// Remove one companion. Only their access goes; the trip's data and other companions stay.
sharingAdmin.delete('/companions/:cid', async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const tripId = c.req.param('id')!
  await db.delete(tripCompanions).where(and(eq(tripCompanions.id, c.req.param('cid')), eq(tripCompanions.trip_id, tripId)))
  return c.json(await adminState(db, tripId, c.get('userId')))
})

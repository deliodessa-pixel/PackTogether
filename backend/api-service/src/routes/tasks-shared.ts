import { and, asc, eq, inArray } from 'drizzle-orm'
import { schema, type DB } from '../db/client'

const { tripTasks, documents } = schema

export const TASK_CATEGORIES = ['documents', 'insurance', 'connectivity', 'bookings', 'transport', 'home', 'other'] as const
export const TASK_STATUSES = ['todo', 'doing', 'done', 'skipped'] as const

const clean = (v: unknown, max = 120) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const uid = () => crypto.randomUUID()

/** A best guess at a category from the title, for copied entries and imports. */
export function guessCategory(title: string): string {
  const t = title.toLowerCase()
  if (/insur|полис|страхов|ביטוח/.test(t)) return 'insurance'
  if (/esim|sim\b|roaming|data plan|offline map|сим|роуминг|סים|גלישה/.test(t)) return 'connectivity'
  if (/car|rental|driv|permit|parking|taxi|transfer|train|аренд|машин|прав|רכב|רישיון/.test(t)) return 'transport'
  if (/book|hotel|reserv|activit|ticket|check.?in|бронир|билет|регистрац|להזמין|כרטיס|מלון|צ'ק/.test(t)) return 'bookings'
  if (/passport|visa|print|document|паспорт|виз|распечат|דרכון|ויזה|להדפיס/.test(t)) return 'documents'
  if (/plant|lock|unplug|trash|mail|pet|полить|выключ|לכבות|להשקות/.test(t)) return 'home'
  return 'other'
}

type Sub = { id: string; title: string; done: boolean }

function readSubtasks(v: unknown, prev: Sub[] = []): Sub[] {
  if (!Array.isArray(v)) return prev
  return v.slice(0, 20).flatMap((s) => {
    const o = (typeof s === 'string' ? { title: s } : s) as Record<string, unknown>
    const title = clean(o?.title, 100)
    if (!title) return []
    const id = clean(o.id, 64) || uid()
    return [{ id, title, done: o.done === true }]
  })
}

/** '' | 'wallet' | 'doc:<id>' where the document belongs to this trip. */
async function readLink(db: DB, tripId: string, v: unknown) {
  const link = clean(v, 80)
  if (!link) return ''
  if (link === 'wallet') return 'wallet'
  if (link.startsWith('doc:')) {
    const [d] = await db.select({ id: documents.id }).from(documents).where(and(eq(documents.id, link.slice(4)), eq(documents.trip_id, tripId)))
    return d ? link : null
  }
  return null
}

/**
 * Turns a request body into task columns. Only fields that were sent are returned, so a
 * PATCH never changes what it did not mention. Returns an error string for bad input.
 */
export async function taskBodyToRow(db: DB, tripId: string, b: Record<string, unknown>, prev?: { subtasks: unknown }) {
  const row: Partial<typeof tripTasks.$inferInsert> = {}
  if ('title' in b) {
    const title = clean(b.title, 100)
    if (!title) return { error: 'Give the task a name.' }
    row.title = title
  }
  if ('category' in b) row.category = TASK_CATEGORIES.includes(b.category as never) ? String(b.category) : 'other'
  if ('notes' in b) row.notes = clean(b.notes, 500)
  if ('dueDate' in b) {
    const d = clean(b.dueDate, 10)
    if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) return { error: 'That due date is not a date.' }
    row.due_date = d
  }
  if ('status' in b) {
    if (!TASK_STATUSES.includes(b.status as never)) return { error: 'Unknown status.' }
    row.status = String(b.status)
  }
  if ('subtasks' in b) row.subtasks = readSubtasks(b.subtasks, (prev?.subtasks as Sub[]) ?? [])
  if ('link' in b) {
    const link = await readLink(db, tripId, b.link)
    if (link === null) return { error: 'That document is not in this trip’s wallet.' }
    row.link = link
  }
  return { row }
}

/**
 * Copies "Before the Trip" packing items into tasks, once each (unique on source_item_id).
 * The packing items themselves are never changed or deleted. Returns the trip's tasks.
 */
export async function copyBeforeTripItems(db: DB, tripId: string, its: { id: string; category: string; name: string; notes: string; packed: boolean; responsible_id: string | null }[]) {
  const load = () => db.select().from(tripTasks).where(eq(tripTasks.trip_id, tripId)).orderBy(asc(tripTasks.created_at))
  const legacy = its.filter((i) => i.category === 'before_trip')
  let tasks = await load()
  if (!legacy.length) return tasks
  // Includes copies someone deleted (kept aside under "deleted:<trip>"), so they never come back.
  const seen = await db.select({ s: tripTasks.source_item_id }).from(tripTasks).where(inArray(tripTasks.source_item_id, legacy.map((i) => i.id)))
  const copied = new Set(seen.map((r) => r.s))
  const missing = legacy.filter((i) => !copied.has(i.id))
  if (!missing.length) return tasks
  await db.insert(tripTasks).values(missing.map((i) => ({
    id: uid(),
    trip_id: tripId,
    title: i.name.slice(0, 100),
    category: guessCategory(i.name),
    notes: i.notes,
    // A ticked entry was already done by the family; everything else starts as To Do.
    status: i.packed ? 'done' : 'todo',
    completed_at: i.packed ? new Date() : null,
    responsible_id: i.responsible_id,
    source_item_id: i.id,
    created_by: 'Packing list',
  }))).onConflictDoNothing()
  tasks = await load()
  return tasks
}

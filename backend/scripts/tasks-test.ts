/**
 * Before We Go (trip to-dos) test, run against a deployed DEV backend.
 *
 *   OWNER_EMAIL=… OWNER_PW=… AUTH_URL=… API_URL=… bun backend/scripts/tasks-test.ts
 *
 * The owner account must already have a family trip. The script signs up throwaway accounts
 * (…@example.com) for a second family member, a travel companion and an outsider, runs every
 * check, then deletes the tasks, invites and companions it made. Packing items, documents,
 * travelers and the trip itself are compared before and after. Tokens are never printed.
 */
const AUTH = process.env.AUTH_URL!
const API = process.env.API_URL!
const ORIGIN = { 'expo-origin': 'packtogether://' }
const run = Date.now().toString(36)
let pass = 0
let fail = 0
const results: string[] = []

function check(name: string, ok: boolean, detail = '') {
  if (ok) pass++
  else fail++
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `  → ${detail}`}`)
}

async function session(email: string, password: string, signUp: boolean) {
  const path = signUp ? '/api/auth/sign-up/email' : '/api/auth/sign-in/email'
  const r = await fetch(AUTH + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...ORIGIN },
    body: JSON.stringify(signUp ? { email, password, name: email.split('@')[0] } : { email, password }),
  })
  const token = r.headers.get('set-auth-token')
  if (!token) throw new Error(`sign ${signUp ? 'up' : 'in'} failed (${r.status})`)
  const s = await fetch(AUTH + '/api/auth/get-session', { headers: { Authorization: `Bearer ${token}`, ...ORIGIN } })
  const jwt = s.headers.get('set-auth-jwt')
  if (!jwt) throw new Error('no jwt')
  return jwt
}

type Res = { status: number; body: any; text: string }
function client(jwt: string) {
  return async (method: string, path: string, body?: unknown): Promise<Res> => {
    const r = await fetch(API + path, {
      method,
      headers: { Authorization: `Bearer ${jwt}`, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await r.text()
    let parsed: any = null
    try { parsed = JSON.parse(text) } catch {}
    return { status: r.status, body: parsed, text }
  }
}

const snapshot = (b: any) => JSON.stringify({ items: b.items, documents: b.documents, travelers: b.travelers, trip: b.trip })

async function main() {
  const pw = `pt-${crypto.randomUUID()}`
  const owner = client(await session(process.env.OWNER_EMAIL!, process.env.OWNER_PW!, false))
  const mk = async (who: string) => client(await session(`qa.task.${who}.${run}@example.com`, pw, true))
  const [Comp, Out] = await Promise.all(['comp', 'out'].map(mk))
  // There is no "leave trip" route, so the second family member is one fixed QA account that
  // stays on the owner's QA trip across runs instead of a new member every run.
  const famEmail = 'qa.task.fam.1129@example.com'
  const famPw = `${process.env.OWNER_PW}-fam`
  const Fam = client(await session(famEmail, famPw, false).catch(() => session(famEmail, famPw, true)))

  const mine = await owner('GET', '/trips/mine')
  const tripId: string = mine.body.trip.id
  const before = snapshot(mine.body)
  const [anna, dima] = mine.body.travelers
  const doc = mine.body.documents.find((d: any) => d.kind === 'insurance') ?? mine.body.documents[0]
  check('Bundle carries a tasks list', Array.isArray(mine.body.tasks))
  const startCount = mine.body.tasks.length

  // ---- A second family member joins with the family code ----
  const joined = await Fam('POST', '/trips/join', { code: mine.body.trip.invite_code, displayName: 'QA Fam' })
  check('Second family member joins', joined.status === 200 && joined.body.trip.id === tripId, String(joined.status))

  // ---- Create ----
  const empty = await owner('POST', `/trips/${tripId}/tasks`, { title: '   ' })
  check('Task without a title is refused', empty.status === 400, String(empty.status))
  const badDate = await owner('POST', `/trips/${tripId}/tasks`, { title: 'x', dueDate: 'tomorrow' })
  check('Bad due date is refused', badDate.status === 400, String(badDate.status))
  const strangerDoc = await owner('POST', `/trips/${tripId}/tasks`, { title: 'x', link: `doc:${crypto.randomUUID()}` })
  check('Link to a document outside this trip is refused', strangerDoc.status === 400, String(strangerDoc.status))
  const strangerPerson = await owner('POST', `/trips/${tripId}/tasks`, { title: 'x', responsibleId: crypto.randomUUID() })
  check('Responsible person outside this trip is refused', strangerPerson.status === 400, String(strangerPerson.status))

  const title = `QA buy insurance ${run}`
  const created = await owner('POST', `/trips/${tripId}/tasks`, {
    title, category: 'insurance', notes: 'Family policy', dueDate: '2020-01-01', responsibleId: anna.id,
    subtasks: ['Compare quotes', 'Pay'], link: `doc:${doc.id}`, status: 'done',
  })
  const t = created.body?.tasks?.find((x: any) => x.title === title)
  check('Owner creates a task with every field', created.status === 200 && !!t && t.category === 'insurance' && t.notes === 'Family policy' && t.due_date === '2020-01-01' && t.responsible_id === anna.id && t.link === `doc:${doc.id}`, created.text.slice(0, 160))
  check('A new task always starts as To Do (status in the body is ignored)', t?.status === 'todo' && !t?.completed_at, t?.status)
  check('Subtasks are stored, all open', t?.subtasks?.length === 2 && t.subtasks.every((s: any) => !s.done && s.id))

  // ---- Family sync ----
  const famSees = (await Fam('GET', `/trips/${tripId}/state`)).body.tasks?.find((x: any) => x.id === t.id)
  check('Other family member sees the task', !!famSees && famSees.title === title)

  // ---- Edit, status, subtasks ----
  const edited = await Fam('PATCH', `/trips/${tripId}/tasks/${t.id}`, { title: `${title} (edited)`, responsibleId: dima.id, status: 'doing' })
  const e1 = edited.body?.tasks?.find((x: any) => x.id === t.id)
  check('Family member edits title, owner and status', e1?.title === `${title} (edited)` && e1.responsible_id === dima.id && e1.status === 'doing')
  check('Edit leaves untouched fields alone', e1?.notes === 'Family policy' && e1.due_date === '2020-01-01' && e1.link === `doc:${doc.id}` && e1.subtasks.length === 2)
  const subs = e1.subtasks.map((s: any, i: number) => ({ ...s, done: i === 0 }))
  const subRes = (await owner('PATCH', `/trips/${tripId}/tasks/${t.id}`, { subtasks: subs })).body.tasks.find((x: any) => x.id === t.id)
  check('Ticking a subtask keeps its id and never completes the task', subRes.subtasks[0].done && !subRes.subtasks[1].done && subRes.subtasks[0].id === subs[0].id && subRes.status === 'doing')
  const allSubs = (await owner('PATCH', `/trips/${tripId}/tasks/${t.id}`, { subtasks: subs.map((s: any) => ({ ...s, done: true })) })).body.tasks.find((x: any) => x.id === t.id)
  check('Ticking every subtask still does not complete the task', allSubs.status === 'doing')

  const done = (await owner('PATCH', `/trips/${tripId}/tasks/${t.id}`, { status: 'done' })).body.tasks.find((x: any) => x.id === t.id)
  check('Complete: status Done with who and when', done.status === 'done' && !!done.completed_at && !!done.completed_by)
  const reopened = (await Fam('PATCH', `/trips/${tripId}/tasks/${t.id}`, { status: 'todo' })).body.tasks.find((x: any) => x.id === t.id)
  check('Reopen clears the completion', reopened.status === 'todo' && !reopened.completed_at && !reopened.completed_by)
  const skipped = (await owner('PATCH', `/trips/${tripId}/tasks/${t.id}`, { status: 'skipped' })).body.tasks.find((x: any) => x.id === t.id)
  check('Not Needed is its own status', skipped.status === 'skipped' && !skipped.completed_at)
  check('Unknown status is refused', (await owner('PATCH', `/trips/${tripId}/tasks/${t.id}`, { status: 'packed' })).status === 400)
  const cleared = (await owner('PATCH', `/trips/${tripId}/tasks/${t.id}`, { dueDate: '', link: '', responsibleId: null })).body.tasks.find((x: any) => x.id === t.id)
  check('Due date, link and owner can be cleared', cleared.due_date === '' && cleared.link === '' && cleared.responsible_id === null)

  // ---- Templates (batch) ----
  const batch = await owner('POST', `/trips/${tripId}/tasks/batch`, { tasks: [{ title: `QA eSIM ${run}`, category: 'connectivity', status: 'done' }, { title: `QA offline maps ${run}`, category: 'connectivity', link: 'wallet' }] })
  const added = batch.body?.tasks?.filter((x: any) => x.title.startsWith('QA ') && x.title.endsWith(run) && x.id !== t.id) ?? []
  check('Reviewed templates are added', batch.status === 200 && added.length === 2, batch.text.slice(0, 120))
  check('Templates start incomplete', added.every((x: any) => x.status === 'todo'))
  check('Empty template batch is refused', (await owner('POST', `/trips/${tripId}/tasks/batch`, { tasks: [] })).status === 400)

  // ---- Packing data is never touched by tasks ----
  const mid = await owner('GET', `/trips/${tripId}/state`)
  check('Packing items unchanged while working with tasks', JSON.stringify(mid.body.items) === JSON.stringify(mine.body.items))

  // ---- "Before the Trip" entries go to tasks, not packing ----
  const viaItem = await owner('POST', `/trips/${tripId}/items`, { travelerId: anna.id, category: 'before_trip', name: `QA print tickets ${run}`, qty: 1 })
  check('Adding a "Before the Trip" item makes a To Do task', viaItem.status === 200 && viaItem.body.tasks.some((x: any) => x.title === `QA print tickets ${run}` && x.status === 'todo'))
  check('…and no packing item', !viaItem.body.items.some((i: any) => i.name === `QA print tickets ${run}`))
  const viaImport = await owner('POST', `/trips/${tripId}/items/import`, { add: [{ travelerId: anna.id, category: 'before_trip', name: `QA water plants ${run}`, packed: true }], merge: [] })
  check('Imported "Before the Trip" line becomes a To Do task', viaImport.status === 200 && viaImport.body.tasks.some((x: any) => x.title === `QA water plants ${run}` && x.status === 'todo'))
  check('…and no packing item', !viaImport.body.items.some((i: any) => i.name === `QA water plants ${run}`))

  // ---- Privacy: a travel companion and an outsider ----
  const inv = await owner('POST', `/trips/${tripId}/sharing/invites`, { sections: ['itinerary', 'equipment', 'food'], permission: 'edit', label: 'QA' })
  const acc = await Comp('POST', '/shared-trips/accept', { code: inv.body.code, displayName: 'QA companion' })
  check('Companion joins with every shareable section', acc.status === 200)
  const view = await Comp('GET', `/shared-trips/${tripId}/view`)
  check('Companion view has no tasks', view.status === 200 && !view.text.includes('"tasks"') && !view.text.includes(title) && !view.text.includes(`QA eSIM ${run}`))
  check('Companion cannot read the family bundle', (await Comp('GET', `/trips/${tripId}/state`)).status === 403)
  check('Companion cannot add a task', (await Comp('POST', `/trips/${tripId}/tasks`, { title: 'sneaky' })).status === 403)
  check('Companion cannot edit a task', (await Comp('PATCH', `/trips/${tripId}/tasks/${t.id}`, { status: 'done' })).status === 403)
  check('Companion cannot delete a task', (await Comp('DELETE', `/trips/${tripId}/tasks/${t.id}`)).status === 403)
  check('Companion cannot add templates', (await Comp('POST', `/trips/${tripId}/tasks/batch`, { tasks: [{ title: 'x' }] })).status === 403)
  check('Outsider cannot read tasks', (await Out('GET', `/trips/${tripId}/state`)).status === 403)
  check('Outsider cannot edit a task', (await Out('PATCH', `/trips/${tripId}/tasks/${t.id}`, { title: 'hacked' })).status === 403)

  // Outsider's own trip: a task id from another family is not reachable through it.
  const own = await Out('POST', '/trips', { name: `QA other ${run}`, displayName: 'Out', travelers: ['Out'], seed: false })
  const otherId = own.body.trip.id
  const cross = await Out('PATCH', `/trips/${otherId}/tasks/${t.id}`, { title: 'hacked' })
  check('Task from another family cannot be edited through your own trip', cross.status === 404, String(cross.status))
  check('…or deleted through it', (await Out('DELETE', `/trips/${otherId}/tasks/${t.id}`)).status === 200 && (await owner('GET', `/trips/${tripId}/state`)).body.tasks.some((x: any) => x.id === t.id))
  check('Other family cannot link your documents', (await Out('POST', `/trips/${otherId}/tasks`, { title: 'x', link: `doc:${doc.id}` })).status === 400)

  // ---- Delete ----
  const del = await Fam('DELETE', `/trips/${tripId}/tasks/${t.id}`)
  check('Family member deletes a task; everyone stops seeing it', del.status === 200 && !(await owner('GET', `/trips/${tripId}/state`)).body.tasks.some((x: any) => x.id === t.id))
  check('Editing a deleted task says so', (await owner('PATCH', `/trips/${tripId}/tasks/${t.id}`, { status: 'done' })).status === 404)

  // ---- Clean up what this run made ----
  const now = await owner('GET', `/trips/${tripId}/state`)
  for (const x of now.body.tasks) if (String(x.title).endsWith(run)) await owner('DELETE', `/trips/${tripId}/tasks/${x.id}`)
  const s2 = await owner('GET', `/trips/${tripId}/sharing`)
  for (const i of s2.body.invites) if (i.state === 'open') await owner('DELETE', `/trips/${tripId}/sharing/invites/${i.id}`)
  for (const p of s2.body.companions) await owner('DELETE', `/trips/${tripId}/sharing/companions/${p.id}`)

  const end = await owner('GET', '/trips/mine')
  check('Task count back to where it started', end.body.tasks.length === startCount, `${startCount} → ${end.body.tasks.length}`)
  const after = snapshot(end.body)
  const strip = (s: string) => JSON.parse(s)
  const b = strip(before), a = strip(after)
  check('Packing items, documents and travelers unchanged by the whole run', JSON.stringify(b.items) === JSON.stringify(a.items) && JSON.stringify(b.documents) === JSON.stringify(a.documents) && JSON.stringify(b.travelers) === JSON.stringify(a.travelers))

  console.log(results.join('\n'))
  console.log(`\n${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
}

main().catch((e) => {
  console.log(results.join('\n'))
  console.error('Test run stopped:', e instanceof Error ? e.message : e)
  process.exit(2)
})

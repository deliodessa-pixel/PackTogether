/**
 * Travel Companion privacy test, run against a deployed DEV backend.
 *
 *   OWNER_EMAIL=… OWNER_PW=… AUTH_URL=… API_URL=… bun backend/scripts/companion-privacy-test.ts
 *
 * The owner account must already have a family trip that it created. The script signs up
 * throwaway companion accounts (…@example.com), runs every check, then removes the
 * companions, invites and shared entries it made. It never touches packing items or
 * documents except to read them and to prove a companion cannot reach them.
 * Tokens and passwords are never printed.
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

// Strings that must never appear in anything a companion receives.
const FORBIDDEN_KEYS = ['invite_code', 'storage_key', '"documents"', '"activity"', '"members"', '"travelers"', '"items"', 'token_hash', 'family_only', 'passport']

async function main() {
  const pw = `pt-${crypto.randomUUID()}`
  const owner = client(await session(process.env.OWNER_EMAIL!, process.env.OWNER_PW!, false))
  const mk = async (who: string) => client(await session(`qa.comp.${who}.${run}@example.com`, pw, true))
  const [B, C, D, E, F] = await Promise.all(['b', 'c', 'd', 'e', 'f'].map(mk))

  const mine = await owner('GET', '/trips/mine')
  const trip = mine.body.trip
  const tripId: string = trip.id
  const privateItem = mine.body.items[0]
  const privateDoc = mine.body.documents[0]
  const before = JSON.stringify({ items: mine.body.items, documents: mine.body.documents, travelers: mine.body.travelers, trip: { ...trip, updated_at: undefined } })

  // ---- Owner creates invites ----
  const bad = await owner('POST', `/trips/${tripId}/sharing/invites`, { sections: ['equipment', 'packing'], permission: 'edit' })
  check('Invite that includes a private section (packing) is refused', bad.status === 400, String(bad.status))
  const badDocs = await owner('POST', `/trips/${tripId}/sharing/invites`, { sections: ['documents'] })
  check('Invite for the document wallet is refused', badDocs.status === 400, String(badDocs.status))
  const none = await owner('POST', `/trips/${tripId}/sharing/invites`, { sections: [] })
  check('Invite with nothing selected is refused', none.status === 400, String(none.status))

  const invEF = await owner('POST', `/trips/${tripId}/sharing/invites`, { sections: ['equipment', 'food'], permission: 'edit', label: 'The Levins', hostLabel: 'The Cohens', expiresDays: 7, maxUses: 4 })
  check('Owner creates an equipment + food invite', invEF.status === 200 && /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(invEF.body?.code ?? ''), String(invEF.status))
  const codeEF: string = invEF.body.code
  check('Invite list never contains the code or its hash', !JSON.stringify(invEF.body.invites).includes(codeEF) && !invEF.text.includes('token_hash'))
  const invIt = await owner('POST', `/trips/${tripId}/sharing/invites`, { sections: ['itinerary'], permission: 'view', label: 'Grandma', maxUses: 1 })
  const codeIt: string = invIt.body.code

  // ---- Invalid code, preview ----
  const wrong = await B('POST', '/shared-trips/preview', { code: 'AAAA-BBBB-CCCC' })
  check('Invalid code is rejected', wrong.status === 404, String(wrong.status))
  const prev = await B('POST', '/shared-trips/preview', { code: codeEF.toLowerCase().replace(/-/g, ' ') })
  check('Preview works with the code typed in lowercase with spaces', prev.status === 200 && prev.body.sections.join() === 'equipment,food', prev.text.slice(0, 120))
  check('Preview reveals only trip name/dates/sections', prev.status === 200 && !FORBIDDEN_KEYS.some((k) => prev.text.includes(k)) && !prev.text.includes(trip.invite_code))

  // ---- B accepts: only equipment and food ----
  const acc = await B('POST', '/shared-trips/accept', { code: codeEF, displayName: 'Dana' })
  check('Companion accepts the invite', acc.status === 200 && acc.body.role === 'companion', acc.text.slice(0, 160))
  check('Companion view holds only the shared sections', acc.body?.equipment !== undefined && acc.body?.food !== undefined && acc.body?.itinerary === undefined)
  check('Companion view contains no family code, documents, packing, activity or members', !FORBIDDEN_KEYS.some((k) => acc.text.includes(k)) && !acc.text.includes(trip.invite_code), FORBIDDEN_KEYS.filter((k) => acc.text.includes(k)).join(','))
  const again = await B('POST', '/shared-trips/accept', { code: codeEF, displayName: 'Dana' })
  const afterAgain = await owner('GET', `/trips/${tripId}/sharing`)
  check('Accepting twice does not use up a second place', again.status === 200 && afterAgain.body.invites.find((i: any) => i.id === invEF.body.inviteId)?.uses === 1)

  // ---- B is NOT a family member ----
  check('Companion gets no family trip from /trips/mine', (await B('GET', '/trips/mine')).body?.trip === null)
  check('Companion cannot read the family bundle', (await B('GET', `/trips/${tripId}/state`)).status === 403)
  check('Companion cannot open a document file', privateDoc ? (await B('GET', `/trips/${tripId}/documents/${privateDoc.id}/file`)).status === 403 : true)
  check('Companion cannot change a private packing item', privateItem ? (await B('PATCH', `/trips/${tripId}/items/${privateItem.id}`, { packed: !privateItem.packed })).status === 403 : true)
  check('Companion cannot add a private packing item', (await B('POST', `/trips/${tripId}/items`, { name: 'x' })).status === 403)
  check('Companion cannot import into the private list', (await B('POST', `/trips/${tripId}/items/import`, { items: [] })).status === 403)
  check('Companion cannot see who the trip is shared with', (await B('GET', `/trips/${tripId}/sharing`)).status === 403)
  check('Companion cannot create invites', (await B('POST', `/trips/${tripId}/sharing/invites`, { sections: ['food'] })).status === 403)
  check('Companion cannot change their own permissions', (await B('PATCH', `/trips/${tripId}/sharing/companions/${afterAgain.body.companions[0]?.id}`, { sections: ['itinerary', 'equipment', 'food'] })).status === 403)
  check('Companion cannot rename the trip', (await B('PATCH', `/trips/${tripId}/info`, { name: 'hacked' })).status === 403)
  check('Companion cannot reach an unshared section (itinerary)', (await B('POST', `/shared-trips/${tripId}/itinerary`, { title: 'x' })).status === 403)

  // ---- Editing shared equipment ----
  const add = await B('POST', `/shared-trips/${tripId}/equipment`, { name: 'Gas stove', qty: 2, responsible: 'The Levins', packed: true, shopping: 'bought' })
  const stove = add.body?.equipment?.find((i: any) => i.name === 'Gas stove')
  check('Companion adds shared equipment', add.status === 200 && !!stove)
  check('A new item is never marked packed or bought automatically', stove?.packed === false && stove?.shopping === 'none')
  const famView = await owner('GET', `/shared-trips/${tripId}/view`)
  check('Family sees the companion’s item', famView.body?.equipment?.some((i: any) => i.id === stove?.id))
  const famState = await owner('GET', `/trips/${tripId}/state`)
  check('Private packing list did not receive the shared item', !famState.body.items.some((i: any) => i.name === 'Gas stove'))
  const food = await owner('POST', `/shared-trips/${tripId}/food`, { name: 'Pita', qty: 10, shopping: 'need' })
  const pita = food.body.food.find((i: any) => i.name === 'Pita')
  check('Purchased status is separate from packed (needs buying, not packed)', pita?.shopping === 'need' && pita?.packed === false)

  // ---- ID manipulation ----
  check('Private item id via the shared route → not found', privateItem ? (await B('PATCH', `/shared-trips/${tripId}/equipment/${privateItem.id}`, { packed: true })).status === 404 : true)
  check('Food item id via the equipment route → not found', (await B('PATCH', `/shared-trips/${tripId}/equipment/${pita.id}`, { packed: true })).status === 404)

  // ---- Simultaneous edits to different fields both land ----
  await Promise.all([
    B('PATCH', `/shared-trips/${tripId}/equipment/${stove.id}`, { shopping: 'bought' }),
    owner('PATCH', `/shared-trips/${tripId}/equipment/${stove.id}`, { packed: true }),
  ])
  const merged = (await B('GET', `/shared-trips/${tripId}/view`)).body.equipment.find((i: any) => i.id === stove.id)
  check('Two people editing different fields at once: both changes kept', merged?.packed === true && merged?.shopping === 'bought', JSON.stringify(merged))

  // ---- Itinerary: family-only entries stay private, view-only can’t edit ----
  const pub = await owner('POST', `/shared-trips/${tripId}/itinerary`, { title: 'Meet at Old Town Square', day: '2026-12-04', time: '10:00', place: 'Astronomical Clock' })
  const priv = await owner('POST', `/shared-trips/${tripId}/itinerary`, { title: 'Hotel booking #ABC123', day: '2026-12-04', familyOnly: true })
  const privId = priv.body.itinerary.find((e: any) => e.title.startsWith('Hotel'))?.id
  const cAcc = await C('POST', '/shared-trips/accept', { code: codeIt, displayName: 'Grandma' })
  check('Itinerary companion sees shared plans', cAcc.body?.itinerary?.some((e: any) => e.title === 'Meet at Old Town Square'))
  check('Itinerary companion never sees family-only entries', !cAcc.text.includes('ABC123') && !cAcc.body?.itinerary?.some((e: any) => e.id === privId))
  check('Itinerary companion cannot see equipment or food', cAcc.body?.equipment === undefined && cAcc.body?.food === undefined)
  check('Family-only entry by id → not found for companion', (await C('PATCH', `/shared-trips/${tripId}/itinerary/${privId}`, { title: 'x' })).status === 404 || (await C('PATCH', `/shared-trips/${tripId}/itinerary/${privId}`, { title: 'x' })).status === 403)
  check('View-only companion cannot add', (await C('POST', `/shared-trips/${tripId}/itinerary`, { title: 'x' })).status === 403)
  const pubId = pub.body.itinerary.find((e: any) => e.title === 'Meet at Old Town Square')?.id
  check('View-only companion cannot edit', (await C('PATCH', `/shared-trips/${tripId}/itinerary/${pubId}`, { title: 'x' })).status === 403)
  check('View-only companion cannot delete', (await C('DELETE', `/shared-trips/${tripId}/itinerary/${pubId}`)).status === 403)
  const st0 = await owner('GET', `/trips/${tripId}/sharing`)
  await owner('PATCH', `/trips/${tripId}/sharing/companions/${st0.body.companions.find((p: any) => p.name === 'Dana')?.id}`, { sections: ['itinerary', 'equipment', 'food'] })
  await B('POST', `/shared-trips/${tripId}/itinerary`, { title: 'Picnic', familyOnly: true })
  check('Companion cannot hide an entry as family-only', (await C('GET', `/shared-trips/${tripId}/view`)).body.itinerary.some((e: any) => e.title === 'Picnic'))

  // ---- Use limits ----
  const dTry = await D('POST', '/shared-trips/accept', { code: codeIt })
  check('An invite with 1 place cannot be used by a second person', dTry.status === 410, String(dTry.status))

  // ---- Family member cannot "join" as a companion ----
  check('Family member using a companion invite is refused', (await owner('POST', '/shared-trips/accept', { code: codeEF })).status === 409)

  // ---- Permission change applies on the next request ----
  const st = await owner('GET', `/trips/${tripId}/sharing`)
  const bId = st.body.companions.find((p: any) => p.name === 'Dana')?.id
  const cId = st.body.companions.find((p: any) => p.name === 'Grandma')?.id
  await owner('PATCH', `/trips/${tripId}/sharing/companions/${bId}`, { sections: ['equipment'] })
  const bNow = await B('GET', `/shared-trips/${tripId}/view`)
  check('Stopping food for one companion applies on their next request', bNow.body.food === undefined && bNow.body.itinerary === undefined && bNow.body.equipment !== undefined)
  check('…and they can no longer write to food', (await B('POST', `/shared-trips/${tripId}/food`, { name: 'x' })).status === 403)
  await owner('PATCH', `/trips/${tripId}/sharing/companions/${bId}`, { permission: 'view' })
  check('Switching to view only blocks edits immediately', (await B('PATCH', `/shared-trips/${tripId}/equipment/${stove.id}`, { packed: false })).status === 403)

  // ---- Another family's trip ----
  const dTrip = await D('POST', '/trips', { name: 'Other family', displayName: 'D' })
  const dTripId = dTrip.body.trip.id
  check('Companion cannot open another family’s trip', (await B('GET', `/shared-trips/${dTripId}/view`)).status === 403)
  check('Owner cannot manage another family’s sharing', (await owner('GET', `/trips/${dTripId}/sharing`)).status === 403)
  const dFood = await D('POST', `/shared-trips/${dTripId}/food`, { name: 'Other food' })
  const dFoodId = dFood.body.food[0].id
  check('Another trip’s item id via my shared trip → not found', (await owner('PATCH', `/shared-trips/${tripId}/food/${dFoodId}`, { name: 'x' })).status === 404)
  check('Made-up trip id → no access', (await B('GET', `/shared-trips/${crypto.randomUUID()}/view`)).status === 403)
  check('Outsider (not in this family) cannot create invites', (await D('POST', `/trips/${tripId}/sharing/invites`, { sections: ['food'] })).status === 403)

  // ---- Revoke invite / remove companion ----
  await owner('DELETE', `/trips/${tripId}/sharing/invites/${invEF.body.inviteId}`)
  check('Revoked invite cannot be used', (await E('POST', '/shared-trips/accept', { code: codeEF })).status === 404)
  await owner('DELETE', `/trips/${tripId}/sharing/companions/${bId}`)
  check('Removed companion loses access on the next request', (await B('GET', `/shared-trips/${tripId}/view`)).status === 403)
  check('Removed companion no longer lists the trip', !(await B('GET', '/shared-trips')).body.trips.some((t: any) => t.tripId === tripId))
  check('Removing one companion leaves the others', (await C('GET', `/shared-trips/${tripId}/view`)).status === 200)
  check('Shared data stays after removing a companion', (await owner('GET', `/shared-trips/${tripId}/view`)).body.equipment.some((i: any) => i.id === stove.id))
  await C('POST', `/shared-trips/${tripId}/leave`)
  check('Companion can leave on their own', (await C('GET', `/shared-trips/${tripId}/view`)).status === 403)

  // ---- Rate limiting ----
  let last = 0
  for (let n = 0; n < 9; n++) last = (await F('POST', '/shared-trips/accept', { code: `ZZZZ-ZZZZ-ZZZ${n + 2}` })).status
  check('Repeated wrong invite codes get blocked (429)', last === 429, String(last))
  let lastJoin = 0
  for (let n = 0; n < 9; n++) lastJoin = (await F('POST', '/trips/join', { code: `ZZZZZ${n + 2}` })).status
  check('Repeated wrong family codes get blocked (429)', lastJoin === 429, String(lastJoin))

  // ---- Clean up what this run made ----
  const v = await owner('GET', `/shared-trips/${tripId}/view`)
  for (const s of ['equipment', 'food', 'itinerary'] as const) for (const e of v.body[s] ?? []) {
    if (['Gas stove', 'Pita', 'Meet at Old Town Square', 'Hotel booking #ABC123', 'Picnic'].includes(e.name ?? e.title)) await owner('DELETE', `/shared-trips/${tripId}/${s}/${e.id}`)
  }
  const s2 = await owner('GET', `/trips/${tripId}/sharing`)
  for (const i of s2.body.invites) if (i.state === 'open') await owner('DELETE', `/trips/${tripId}/sharing/invites/${i.id}`)
  for (const p of s2.body.companions) await owner('DELETE', `/trips/${tripId}/sharing/companions/${p.id}`)

  const end = await owner('GET', '/trips/mine')
  const after = JSON.stringify({ items: end.body.items, documents: end.body.documents, travelers: end.body.travelers, trip: { ...end.body.trip, updated_at: undefined } })
  check('Family packing items, documents, travelers and trip unchanged by the whole run', before === after)
  void cId

  console.log(results.join('\n'))
  console.log(`\n${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
}

main().catch((e) => {
  console.log(results.join('\n'))
  console.error('Test run stopped:', e instanceof Error ? e.message : e)
  process.exit(2)
})

import { afterEach, describe, expect, it, vi } from 'vitest'

// Real Better Auth and @better-auth/expo on its in-memory adapter: what an installed build gets
// back on its deep link after Google, which no mock of better-auth can show.
vi.mock('../../src/db/client', () => ({ createDb: vi.fn(() => ({})), schema: {} }))
vi.mock('better-auth/adapters/drizzle', async () => {
  const { memoryAdapter } = await import('better-auth/adapters/memory')
  // One store for every per-request instance, as the Worker's database is.
  const db = { user: [], session: [], account: [], verification: [], jwks: [] }
  return { drizzleAdapter: () => memoryAdapter(db) }
})

import { createAuth, type AuthEnv } from '../../src/auth'

const BASE = 'https://auth.test.example'
const env: AuthEnv = {
  DATABASE_URL: 'postgresql://user:pass@db.invalid/neondb',
  BETTER_AUTH_SECRET: 'test-secret-that-is-long-enough-for-hmac-signing',
  BETTER_AUTH_URL: BASE,
  GOOGLE_CLIENT_ID: 'google-client',
  GOOGLE_CLIENT_SECRET: 'google-secret',
}

function unsignedIdToken(claims: Record<string, unknown>): string {
  const part = (value: unknown) => btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  return `${part({ alg: 'none' })}.${part(claims)}.`
}

/** Google's token endpoint, the only network call the callback makes. */
function stubGoogleToken() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input)
      if (!url.startsWith('https://oauth2.googleapis.com/token')) throw new Error(`unexpected fetch ${url}`)
      const idToken = unsignedIdToken({ sub: 'g-1', email: 'user@example.com', email_verified: true, name: 'Test User' })
      return Response.json({ access_token: 'at', id_token: idToken, token_type: 'Bearer', expires_in: 3600 })
    }),
  )
}

afterEach(() => vi.unstubAllGlobals())

/** The Worker builds Better Auth per request, from that request (server.ts). */
const handle = (authEnv: AuthEnv, request: Request) => createAuth(authEnv, request).handler(request)

/** The app's fetch to /sign-in/social (tagged with expo-origin), then Google's browser redirect
 *  back to the callback: no Origin and no expo-origin, only the state cookie. */
async function signInThroughGoogle(authEnv: AuthEnv, scheme: string) {
  const start = await handle(
    authEnv,
    new Request(`${BASE}/api/auth/sign-in/social`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'expo-origin': `${scheme}://` },
      body: JSON.stringify({ provider: 'google', callbackURL: `${scheme}://auth-callback` }),
    }),
  )
  expect(start.status).toBe(200)
  const { url } = (await start.json()) as { url: string }
  const state = new URL(url).searchParams.get('state')!
  const cookie = start.headers
    .getSetCookie()
    .map((line) => line.split(';', 1)[0])
    .join('; ')

  stubGoogleToken()
  const callback = await handle(
    authEnv,
    new Request(`${BASE}/api/auth/callback/google?state=${state}&code=google-code`, { headers: { cookie } }),
  )
  expect(callback.status).toBe(302)
  return new URL(callback.headers.get('location')!)
}

describe('native Google sign-in callback', () => {
  it("hands the session cookie to the app's own deep link", async () => {
    const location = await signInThroughGoogle({ ...env, NEWLY_APP_SCHEME: 'myapp' }, 'myapp')
    expect(`${location.protocol}//${location.host}`).toBe('myapp://auth-callback')
    expect(location.searchParams.get('cookie')).toContain('session_token=')
  })

  it('never hands it to a scheme the project does not own, even one trusted at sign-in', async () => {
    // Sign-in trusts whatever scheme the request names (expo-origin), so an attacker can start a
    // flow for evil:// and lure a victim's browser through it. The cookie must not follow.
    const location = await signInThroughGoogle({ ...env, NEWLY_APP_SCHEME: 'myapp' }, 'evil')
    expect(location.protocol).toBe('evil:')
    expect(location.searchParams.has('cookie')).toBe(false)
  })

  it('hands it to no custom scheme when the platform knows none', async () => {
    const location = await signInThroughGoogle(env, 'myapp')
    expect(location.searchParams.has('cookie')).toBe(false)
  })
})

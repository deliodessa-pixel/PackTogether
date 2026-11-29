import { describe, expect, it, vi } from 'vitest'

// Real Better Auth and plugins, with its own in-memory adapter in place of Drizzle/Neon: this
// pins how oauthPopup behaves on Apple's form_post callback, which no mock of better-auth can show.
vi.mock('../../src/db/client', () => ({ createDb: vi.fn(() => ({})), schema: {} }))
vi.mock('better-auth/adapters/drizzle', async () => {
  const { memoryAdapter } = await import('better-auth/adapters/memory')
  return { drizzleAdapter: () => memoryAdapter({ user: [], session: [], account: [], verification: [], jwks: [] }) }
})

import { createAuth } from '../../src/auth'

const BASE = 'https://auth.test.example'
const auth = createAuth({
  DATABASE_URL: 'postgresql://user:pass@db.invalid/neondb',
  BETTER_AUTH_SECRET: 'test-secret-that-is-long-enough-for-hmac-signing',
  BETTER_AUTH_URL: BASE,
  APPLE_CLIENT_ID: 'com.example.web',
  APPLE_CLIENT_SECRET: 'apple-secret',
})

function cookiesOf(res: Response): Map<string, string> {
  const jar = new Map<string, string>()
  for (const line of res.headers.getSetCookie()) {
    const pair = line.split(';', 1)[0] ?? ''
    const at = pair.indexOf('=')
    jar.set(pair.slice(0, at), pair.slice(at + 1))
  }
  return jar
}

async function startApplePopup() {
  const res = await auth.handler(
    new Request(`${BASE}/api/auth/oauth-popup/start?provider=apple&popupNonce=n1&popupOrigin=${encodeURIComponent('http://localhost:8081')}`),
  )
  expect(res.status).toBe(302)
  const jar = cookiesOf(res)
  const marker = [...jar.keys()].find((name) => name.endsWith('oauth_popup'))
  expect(marker).toBeDefined()
  const state = new URL(res.headers.get('location')!).searchParams.get('state')!
  return { jar, marker: marker!, state }
}

describe("Apple's form_post callback in a sign-in popup", () => {
  it('keeps the popup marker through the POST bounce to the GET callback', async () => {
    const { jar, marker, state } = await startApplePopup()
    const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ')
    const res = await auth.handler(
      new Request(`${BASE}/api/auth/callback/apple`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', cookie, origin: 'https://appleid.apple.com' },
        // A successful sign-in: code and state, no error.
        body: new URLSearchParams({ state, code: 'apple-code' }).toString(),
      }),
    )
    expect(res.status).toBe(302)
    const bounce = new URL(res.headers.get('location')!)
    expect(bounce.pathname).toBe('/api/auth/callback/apple')
    expect(bounce.searchParams.get('code')).toBe('apple-code')
    // Expiring it here is the bug: the GET callback would then never post back to the opener.
    expect(cookiesOf(res).has(marker)).toBe(false)

    // The GET leg still owns the marker. An error stands in for Apple's token exchange (no network).
    bounce.searchParams.set('error', 'access_denied')
    const get = await auth.handler(new Request(bounce, { headers: { cookie } }))
    const html = await get.text()
    expect(get.headers.get('content-type')).toContain('text/html')
    expect(html).toContain('"targetOrigin":"http://localhost:8081"')
    expect(html).toContain('"nonce":"n1"')
    expect(html).toContain('access_denied')
  })
})

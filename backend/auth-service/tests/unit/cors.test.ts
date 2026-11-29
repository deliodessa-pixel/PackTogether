import { describe, expect, it } from 'vitest'
import server from '../../src/server'

// Real Better Auth, no mocks: the allowlist is whatever its trusted-origin matcher says.
// A reflected Origin with credentials lets any website read a signed-in user's JWT
// from /api/auth/token, so an untrusted Origin must get no CORS grant at all.

const env = {
  NEWLY_ENV: 'test',
  LOG_LEVEL: 'silent',
  DATABASE_URL: 'postgresql://u:p@db.invalid/neondb',
  BETTER_AUTH_SECRET: 'test-secret-test-secret-test-secret',
  BETTER_AUTH_URL: 'https://auth-p1-dev.api-dev.newlyapp.com',
  TRUSTED_ORIGINS: 'https://shop.example.com',
} as unknown as Parameters<NonNullable<typeof server.fetch>>[1]

const ctx = { waitUntil: () => {}, passThroughOnException: () => {} } as unknown as ExecutionContext

const PREVIEW = 'https://0b6c3a8e-1d2f-4a5b-9c7d-112233445566-dev-preview.newly.app'

function call(origin: string | null, method = 'GET') {
  const headers: Record<string, string> = {}
  if (origin) headers.Origin = origin
  if (method === 'OPTIONS') headers['Access-Control-Request-Method'] = 'GET'
  const req = new Request('https://auth-p1-dev.api-dev.newlyapp.com/api/auth/token', { method, headers })
  return server.fetch!(req as Parameters<NonNullable<typeof server.fetch>>[0], env, ctx) as Promise<Response>
}

describe('auth-service CORS', () => {
  it("never grants credentials to Apple's form-post origin, even with Apple sign-in on", async () => {
    const appleEnv = { ...(env as object), APPLE_CLIENT_ID: 'com.example.web', APPLE_CLIENT_SECRET: 'apple-secret' }
    for (const method of ['GET', 'OPTIONS']) {
      const headers: Record<string, string> = { Origin: 'https://appleid.apple.com' }
      if (method === 'OPTIONS') headers['Access-Control-Request-Method'] = 'GET'
      const req = new Request('https://auth-p1-dev.api-dev.newlyapp.com/api/auth/token', { method, headers })
      const res = (await server.fetch!(req as Parameters<NonNullable<typeof server.fetch>>[0], appleEnv as typeof env, ctx)) as Response
      expect(res.headers.get('access-control-allow-origin'), method).toBeNull()
      expect(res.headers.get('access-control-allow-credentials'), method).toBeNull()
    }
  })

  const untrusted = [
    'https://evil.example',
    'https://x.modal.host',
    'https://newlyopenreplay.newly.app',
    'https://support-preview.newly.app',
    'chrome-extension://abcdefghijklmnop',
    'capacitor://localhost',
    'https://0b6c3a8e-1d2f-4a5b-9c7d-112233445566-preview.newly.app.evil.example',
    'http://0b6c3a8e-1d2f-4a5b-9c7d-112233445566-preview.newly.app',
    'null',
  ]

  for (const method of ['GET', 'OPTIONS']) {
    for (const origin of untrusted) {
      it(`${method} from ${origin} gets no Allow-Origin and no Allow-Credentials`, async () => {
        const res = await call(origin, method)
        expect(res.headers.get('access-control-allow-origin')).toBeNull()
        expect(res.headers.get('access-control-allow-credentials')).toBeNull()
      })
    }

    for (const origin of [
      PREVIEW,
      'https://0b6c3a8e-1d2f-4a5b-9c7d-112233445566-preview.newly.app',
      'https://0b6c3a8e-1d2f-4a5b-9c7d-112233445566-code-dev-preview.newly.app',
      'https://0b6c3a8e-1d2f-4a5b-9c7d-112233445566-web-p5104.newly.app',
      'https://shop.example.com',
      'http://localhost:8081',
    ]) {
      it(`${method} from trusted ${origin} is echoed with credentials`, async () => {
        const res = await call(origin, method)
        expect(res.headers.get('access-control-allow-origin')).toBe(origin)
        expect(res.headers.get('access-control-allow-credentials')).toBe('true')
        expect(res.headers.get('vary')).toMatch(/origin/i)
      })
    }
  }

  it('a request without an Origin gets no wildcard', async () => {
    const res = await call(null, 'OPTIONS')
    expect(res.headers.get('access-control-allow-origin')).toBeNull()
    expect(res.headers.get('access-control-allow-credentials')).toBeNull()
  })
})

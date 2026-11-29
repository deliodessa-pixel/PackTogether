import { SELF } from 'cloudflare:test'
import { describe, expect, it } from 'vitest'

// The api authenticates by Bearer header only. Any origin may call it, but no
// response may be credentialed or echo the caller's Origin.
describe('CORS middleware (workerd)', () => {
  for (const method of ['OPTIONS', 'GET']) {
    for (const origin of ['https://evil.example', 'https://app.example.com']) {
      it(`${method} /me from ${origin}: wildcard, never credentialed`, async () => {
        const res = await SELF.fetch('https://example.com/me', {
          method,
          headers: { Origin: origin, 'Access-Control-Request-Method': 'GET' },
        })
        expect(res.headers.get('access-control-allow-origin')).toBe('*')
        expect(res.headers.get('access-control-allow-credentials')).toBeNull()
      })
    }
  }

  it('preflight allows the Bearer header and caches for a day', async () => {
    const res = await SELF.fetch('https://example.com/me', {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://app.example.com',
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'Authorization, Content-Type',
      },
    })
    expect(res.headers.get('access-control-allow-methods')).toMatch(/GET/)
    expect(res.headers.get('access-control-allow-headers')).toMatch(/Authorization/)
    expect(res.headers.get('access-control-max-age')).toBe('86400')
  })
})

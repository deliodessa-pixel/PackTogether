import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { instrument, type ResolveConfigFn } from '@microlabs/otel-cf-workers'
import { APPLE_FORM_POST_ORIGIN, createAuth, type AuthEnv } from './auth'

interface Bindings extends AuthEnv {
  NEWLY_ENV: string
  NEWLY_PROJECT_ID: string
  LOG_LEVEL: string
  // Uptrace OTLP exporter — kept in sync with api-service. UPTRACE_OTLP_URL is
  // a per-env [vars] entry; UPTRACE_DSN is a Worker Secret PUT'd by deploy.sh.
  UPTRACE_OTLP_URL: string
  UPTRACE_DSN: string
}

type Variables = Record<string, never>

const app = new Hono<{ Bindings: Bindings; Variables: Variables }>()

// Credentialed CORS only for Better Auth's trusted http(s) origins: a reflected Origin
// would let any website read a signed-in user's JWT from /api/auth/token. Non-http
// schemes are trusted for app deep links only; an extension page can claim one.
app.use('*', async (c, next) => {
  const origin = c.req.header('origin')
  const trusted =
    !!origin &&
    /^https?:\/\//i.test(origin) &&
    origin !== APPLE_FORM_POST_ORIGIN &&
    (await createAuth(c.env, c.req.raw).$context).isTrustedOrigin(origin)
  return cors({
    origin: trusted ? origin : () => null,
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Authorization', 'Content-Type', 'X-Request-Id'],
    credentials: trusted,
    maxAge: 86400,
  })(c, next)
})

app.get('/health', (c) => c.json({ ok: true, service: 'auth' }))
app.get('/healthz', (c) => c.json({ ok: true, service: 'auth' }))

app.all('/api/auth/*', (c) => {
  const auth = createAuth(c.env, c.req.raw)
  return auth.handler(c.req.raw)
})

const handler = {
  fetch: app.fetch,
}

const otelConfig: ResolveConfigFn = (env: Bindings) => ({
  exporter: {
    url: env.UPTRACE_OTLP_URL,
    headers: { 'uptrace-dsn': env.UPTRACE_DSN ?? '' },
  },
  service: {
    name: `${env.NEWLY_PROJECT_ID ?? 'unknown'}-auth`,
    version: env.NEWLY_ENV ?? 'unknown',
    namespace: 'newly-tenant',
  },
})

export default instrument(handler, otelConfig)

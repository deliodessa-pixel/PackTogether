import { Hono } from 'hono'
import { instrument, type ResolveConfigFn } from '@microlabs/otel-cf-workers'
import { corsMiddleware } from './middleware/cors'
import { loggerMiddleware } from './middleware/logger'
import { errorHandler } from './middleware/error'
import type { HonoEnv } from './env'
import { healthRoutes } from './routes/health'
import { meRoutes } from './routes/me'
import { tripRoutes } from './routes/trips'
import { sharedRoutes } from './routes/shared'

const app = new Hono<HonoEnv>()
app.use('*', loggerMiddleware)
app.use('*', corsMiddleware)
app.onError(errorHandler)

app.route('/', healthRoutes)
app.route('/', meRoutes)
app.route('/', tripRoutes)
app.route('/', sharedRoutes)

const handler = { fetch: app.fetch }

// OTLP/HTTP exporter to the Newly platform Uptrace instance (see infra/uptrace/
// and docs/superpowers/specs/2026-06-28-cf-native-observability.md). The DSN
// authorises ingest into the env-shared Uptrace project; per-tenant filtering
// is done at query time on the `tenant.id` attribute.
const otelConfig: ResolveConfigFn = (env: HonoEnv['Bindings']) => ({
  exporter: {
    url: env.UPTRACE_OTLP_URL,
    headers: { 'uptrace-dsn': env.UPTRACE_DSN ?? '' },
  },
  service: {
    name: `${env.NEWLY_PROJECT_ID ?? 'unknown'}-api`,
    version: env.NEWLY_ENV ?? 'unknown',
    namespace: 'newly-tenant',
  },
})

export default instrument(handler, otelConfig)

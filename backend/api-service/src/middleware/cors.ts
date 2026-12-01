import { cors } from 'hono/cors'

// The api authenticates by Bearer header only, never a cookie, so any origin may
// call it and no response is credentialed: there is nothing ambient to steal.
export const corsMiddleware = cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Authorization', 'Content-Type', 'X-Request-Id', 'X-Upload-Meta'],
  maxAge: 86400,
})

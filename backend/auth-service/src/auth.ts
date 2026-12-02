import { betterAuth, type BetterAuthPlugin } from 'better-auth'
import { createAuthMiddleware } from 'better-auth/api'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { expo } from '@better-auth/expo'
import { bearer, jwt, oauthPopup } from 'better-auth/plugins'
import { and, eq } from 'drizzle-orm'
import { createDb } from './db/client'
import { account, user as userTable } from './db/schema'
import { sendNewlyEmail } from './email'
import { authEmail, type AuthEmailKind } from './emailTemplates'

export interface AuthEnv {
  DATABASE_URL: string
  BETTER_AUTH_SECRET: string
  BETTER_AUTH_URL: string
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  APPLE_CLIENT_ID?: string
  APPLE_CLIENT_SECRET?: string
  /** The iOS bundle id: the audience of tokens from the native Apple sheet. */
  APPLE_APP_BUNDLE_IDENTIFIER?: string
  TRUSTED_ORIGINS?: string
  NEWLY_EMAIL_URL?: string
  NEWLY_EMAIL_TOKEN?: string
  NEWLY_APP_NAME?: string
  /** `expo.scheme` from the project's app.json, comma-separated; bound by the platform at deploy. */
  NEWLY_APP_SCHEME?: string
}

/**
 * Origins the Newly platform itself serves app previews from. Better Auth
 * matches these as GLOBS (`?` is one character), not regex. They are merged with,
 * never replaced by, `TRUSTED_ORIGINS`.
 *
 * The http(s) entries are also the credentialed CORS allowlist (server.ts), so each
 * can read a signed-in user's JWT. Session previews only:
 * `<session uuid>[-<port>]-preview.newly.app` (`-dev-preview` on dev, `-p<PR>` on PR
 * previews), anchored on the uuid so other newly.app hosts (support-preview) stay out.
 */
const PLATFORM_TRUSTED_ORIGINS = [
  'exp://',
  'https://????????-????-????-????-????????????-*.newly.app',
  'http://localhost',
  'http://localhost:*',
]

/**
 * Apple answers web sign-in with a cross-site form POST from this origin, which Better
 * Auth's origin check must trust (its Apple docs). Trusted for that POST only: server.ts
 * never grants it credentialed CORS.
 */
export const APPLE_FORM_POST_ORIGIN = 'https://appleid.apple.com'

/**
 * Better Auth bounces Apple's form POST to the GET callback, and oauthPopup's after-hook
 * spends its marker cookie on that bounce, so the real callback never posts the token to
 * the popup's opener (better-auth 1.7.15). Hide the marker from the bounce only.
 */
const keepPopupMarkerThroughFormPost = {
  id: 'keep-popup-marker-through-form-post',
  hooks: {
    before: [
      {
        matcher: (ctx) => ctx.request?.method === 'POST' && Boolean(ctx.path?.startsWith('/callback/')),
        handler: createAuthMiddleware(async (ctx) => {
          const cookie = ctx.headers?.get('cookie')
          if (!cookie) return
          const marker = ctx.context.createAuthCookie('oauth_popup').name
          const kept = cookie
            .split(';')
            .filter((part) => part.split('=', 1)[0]?.trim() !== marker)
            .join(';')
          if (kept === cookie) return
          const headers = new Headers(ctx.headers)
          headers.set('cookie', kept)
          return { context: { headers } }
        }),
      },
    ],
  },
} satisfies BetterAuthPlugin

const ANY_SCHEME = /^[a-z][a-z0-9.+-]*:\/\//i
const HTTP_SCHEME = /^https?:\/\//i

/**
 * The app's own deep-link origin (`myapp://`), read off the request the
 * `@better-auth/expo` client tags with `expo-origin`.
 *
 * Every Newly app picks its own scheme, so the scheme cannot be baked into
 * `TRUSTED_ORIGINS` at provisioning time. A per-request `trustedOrigins`
 * function is not enough either: the callbackURL check reads the static list
 * captured at `betterAuth()` init, and the expo client rewrites a relative
 * `callbackURL` into `myapp:///auth-callback` before sending it. The Worker
 * builds the auth instance per request, so the scheme goes in statically here.
 *
 * Pages a browser serves from a site have an http(s) `Origin`, so trusting the scheme
 * the request arrived with costs no CSRF protection. Extension pages can claim other
 * schemes, which is why server.ts never grants CORS to a non-http(s) Origin.
 *
 * This lets such an app call the auth routes; it never vouches for the deep link a
 * session is handed to. Any caller can name any scheme here, and the OAuth callback
 * (a browser redirect with no `expo-origin`) would then give the session cookie to
 * whichever app owns that scheme. Only `appSchemes` (config) is trusted there.
 */
function appSchemeOrigin(request?: Request): string[] {
  const origin = request?.headers.get('expo-origin') ?? request?.headers.get('origin') ?? ''
  if (!ANY_SCHEME.test(origin) || HTTP_SCHEME.test(origin)) return []
  return [origin.slice(0, origin.indexOf('://') + 3)]
}

const BARE_SCHEME = /^[a-z][a-z0-9.+-]*$/i

/**
 * The project's own deep-link origins: `expo.scheme` from its app.json, which the
 * platform binds as `NEWLY_APP_SCHEME` at deploy. `@better-auth/expo` puts the session
 * cookie on a callback's deep link only when that origin is trusted, and Google's or
 * Apple's redirect back carries no `expo-origin`, so an installed build finishes a
 * browser sign-in only through this.
 */
function appSchemes(env: AuthEnv): string[] {
  return (env.NEWLY_APP_SCHEME ?? '')
    .split(',')
    .map((scheme) => scheme.trim())
    .filter((scheme) => BARE_SCHEME.test(scheme) && !/^https?$/i.test(scheme))
    .map((scheme) => `${scheme}://`)
}

/**
 * App Store account deletion expects apps with Sign in with Apple to revoke the
 * user's Apple token (TN3194). The redirect sign-in stores Apple's refresh token,
 * so hand it back to Apple before Better Auth deletes the account row.
 */
async function revokeAppleTokens(env: AuthEnv, userId: string) {
  if (!env.APPLE_CLIENT_ID || !env.APPLE_CLIENT_SECRET) return
  const rows = await createDb(env.DATABASE_URL)
    .select({ refreshToken: account.refreshToken })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, 'apple')))
  for (const { refreshToken } of rows) {
    if (!refreshToken) continue
    const res = await fetch('https://appleid.apple.com/auth/revoke', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: env.APPLE_CLIENT_ID,
        client_secret: env.APPLE_CLIENT_SECRET,
        token: refreshToken,
        token_type_hint: 'refresh_token',
      }),
    })
    if (!res.ok) console.error('apple token revoke failed', res.status, await res.text())
  }
}

export function createAuth(env: AuthEnv, request?: Request) {
  const socialProviders: Record<string, any> = {}
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    socialProviders.google = { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET }
  }
  const appleOn = Boolean(env.APPLE_CLIENT_ID && env.APPLE_CLIENT_SECRET)
  if (appleOn) {
    // Accept both the web Service ID (Android/web redirect) and the iOS bundle id (native sheet).
    const audience = [env.APPLE_CLIENT_ID!, ...(env.APPLE_APP_BUNDLE_IDENTIFIER ? [env.APPLE_APP_BUNDLE_IDENTIFIER] : [])]
    socialProviders.apple = { clientId: env.APPLE_CLIENT_ID, clientSecret: env.APPLE_CLIENT_SECRET, audience }
  }
  const configuredOrigins = env.TRUSTED_ORIGINS
    ? env.TRUSTED_ORIGINS.split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : []
  const emailOn = Boolean(env.NEWLY_EMAIL_URL && env.NEWLY_EMAIL_TOKEN)
  // Better Auth logs and swallows send failures: sign-up and reset still succeed without the email.
  // So each failure is logged (error code and the email's domain only, never the address or link).
  const send = (to: string, kind: AuthEmailKind, url: string) =>
    sendNewlyEmail(env, { to, ...authEmail(kind, { appName: env.NEWLY_APP_NAME || 'TikYarok', url }) }).then(
      ({ id }) => console.log(`auth email sent kind=${kind} id=${id}`),
      (err) => {
        console.error(`auth email failed kind=${kind} domain=${to.split('@')[1] ?? '?'} error=${err instanceof Error ? err.message : String(err)}`)
        throw err
      },
    )
  return betterAuth({
    database: drizzleAdapter(createDb(env.DATABASE_URL), { provider: 'pg' }),
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    trustedOrigins: [
      ...new Set([
        ...PLATFORM_TRUSTED_ORIGINS,
        ...(appleOn ? [APPLE_FORM_POST_ORIGIN] : []),
        ...configuredOrigins,
        ...appSchemes(env),
        ...appSchemeOrigin(request),
      ]),
    ],
    emailAndPassword: {
      enabled: true,
      // A reset link (single-use, 1 hour) ends every other session of that account.
      revokeSessionsOnPasswordReset: true,
      // Opening the emailed link proves the inbox is theirs. Better Auth links a Google
      // sign-in to an existing email account only once that email is verified (its
      // requireLocalEmailVerified default), which blocks someone who registered another
      // person's address from taking over their Google sign-in.
      onPasswordReset: async ({ user }: { user: { id: string } }) => {
        await createDb(env.DATABASE_URL).update(userTable).set({ emailVerified: true }).where(eq(userTable.id, user.id))
      },
      ...(emailOn
        ? {
            sendResetPassword: ({ user, url }: { user: { email: string }; url: string }) =>
              send(user.email, 'reset', url),
          }
        : {}),
    },
    ...(emailOn
      ? {
          emailVerification: {
            sendOnSignUp: true,
            sendVerificationEmail: ({ user, url }: { user: { email: string }; url: string }) =>
              send(user.email, 'verify', url),
          },
        }
      : {}),
    // App Store (5.1.1(v)) and Google Play both require in-app account deletion;
    // Better Auth ships it off. It still demands the password or a fresh session.
    // A failed Apple revoke never blocks the deletion itself.
    user: {
      deleteUser: {
        enabled: true,
        beforeDelete: (user) =>
          revokeAppleTokens(env, user.id).catch((err) => console.error('apple token revoke failed', err)),
      },
    },
    socialProviders,
    // Web Google/Apple sign-in runs in a popup (oauthPopup): the redirect's state cookie
    // would land in a different partition than the preview's. The popup hands back the
    // signed session token, which the web client sends as a bearer from then on.
    plugins: [expo(), jwt(), bearer({ requireSignature: true }), oauthPopup(), keepPopupMarkerThroughFormPost],
    // Web previews (*.newly.app) call this host (*.newlyapp.com) cross-site, so Lax
    // would drop the session. Partitioned keys the cookie to the embedding site:
    // a page on any other site gets no cookie to replay against /api/auth/token.
    advanced: {
      defaultCookieAttributes: { sameSite: 'none', secure: true, httpOnly: true, partitioned: true },
    },
  })
}

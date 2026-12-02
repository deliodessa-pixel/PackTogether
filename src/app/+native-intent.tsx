/**
 * Google and Apple sign-in in the browser end on `expobase://auth-callback`. The auth client
 * reads that link itself; the router would otherwise open a missing screen. Send it home, or
 * back to sign-in with the reason when the sign-in was refused.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  if (!/auth-callback/.test(path)) return path;
  const error = path.match(/[?&]error=([^&#]+)/)?.[1];
  return error ? `/sign-in?oauthError=${encodeURIComponent(decodeURIComponent(error))}` : '/';
}

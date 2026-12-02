---
name: sign-in-options
description: "Password reset, Google and Apple sign-in: real root causes (Dec 2026), linking rule, what still needs the owner"
metadata:
  node_type: memory
  type: project
  originSessionId: 52f01d94-8041-4742-bba1-96f8e2348220
  modified: 2026-12-02T19:09:30.821Z
---

The sign-in screen has "Forgot password?" (an email link opens the reset-password screen through the expobase:// deep link), "Continue with Apple" (first, the native sheet on iOS) and "Continue with Google".
- Dec 2026 root cause for reset: no reset email had EVER been delivered. Newly Email is bound, but the app has no verified sending domain, so every send failed with `sender_domain_not_verified` (Better Auth swallows that error). The fix needs a domain for the app's email, verified in Newly Email. Then redeploy dev and prod.
- Dec 2026 root cause for Google: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are listed for the auth service on dev but at least one is empty, so the server answers PROVIDER_NOT_FOUND. Prod has neither. The redirect URIs for the Google "Web application" client are https://auth-9f1b3ddf-82b7-4008-832d-ba815d02af8f-dev.api.newlyapp.com/api/auth/callback/google (and the same with -prod).
- Linking: Better Auth links Google to an existing email account only if that account's email is verified (the default; keep it, it blocks pre-registration takeover). A successful password reset now marks the email verified (onPasswordReset), and a reset also ends the account's other sessions. A refused link comes back as ?error=account_not_linked, which +native-intent.tsx sends to the sign-in screen with an explanation.
- Accounts with no password (Google or Apple) delete with a plain confirm and need a recent sign-in.
- The reset-password route must stay LAST in the root Stack. If it comes earlier, sign-in lands on it instead of home.

**Why:** the user asked for password recovery plus Google and Apple sign-in, verified end to end. They don't want anything reported fixed before that.
**How to apply:** Don't remove the Apple button while Google exists (App Store 4.8). The QA account qa.import.1129@example.com / packtest1234 is "Tester" on the Prague & Windsor trip. The read-only database role cannot read the reset tokens, so a full reset test needs a real inbox.

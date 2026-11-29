---
name: sign-in-options
description: Password reset, Google and Apple sign-in setup (Nov 2026) and what still needs keys
metadata:
  type: project
---

The sign-in screen has "Forgot password?" (an email link opens the reset-password screen through the expobase:// deep link). It also has "Continue with Apple" (first, the native sheet on iOS) and "Continue with Google".
- Reset emails go through Newly Email and were live on dev in Nov 2026.
- Google and Apple only work once these keys are saved for the auth service: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, APPLE_CLIENT_ID (Service ID) and APPLE_CLIENT_SECRET, plus APPLE_APP_BUNDLE_IDENTIFIER (the iOS bundle id, accepted as the native token audience). Until then the buttons show "isn't switched on yet".
- Accounts with no password (Google or Apple) delete with a plain confirm and need a recent sign-in.
- The reset-password route must stay LAST in the root Stack. If it comes earlier, sign-in lands on it instead of home.

**Why:** the user asked for password recovery plus Google and Apple sign-in.
**How to apply:** Don't remove the Apple button while Google exists (App Store 4.8). The QA account qa.import.1129@example.com is "Tester" on the Prague & Windsor trip.

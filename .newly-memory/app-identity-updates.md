---
name: app-identity-updates
description: "Permanent app ID app.tikyarok (Dec 2026) and the beta distribution choice (APK files, no OTA)"
metadata:
  node_type: memory
  type: project
  originSessionId: 52f01d94-8041-4742-bba1-96f8e2348220
  modified: 2026-12-01T17:23:53.823Z
---

Android package and iOS bundle ID are both `app.tikyarok`, set Dec 1 2026 at the user's choice. Before that, Android was the shared `app.newly.preview`. Never change it again: it is the app's identity on Google Play and the App Store. Slug `expo-base` and scheme `expobase` were left unchanged.

Beta distribution: the user chose to keep sending APK files (a new APK per fix). There is no OTA. Newly's live updates only reach iOS App Store builds. Android OTA through EAS would need the user's own Expo account and token, which can't be handled from the chat. Google Play internal testing (auto-updates) and TestFlight were offered and declined for now.

**Why:** the user asked for OTA for Android testers, which Newly can't do today.
**How to apply:** for each fix, run build_mobile_preview and then download_android_apk. If they later want hands-free updates, offer Play internal testing (publish_to_google_play) or, after the App Store launch, enable_ota_updates for iOS. Google sign-in on Android needs an OAuth client for package app.tikyarok plus the upload-key SHA-1. QA account qa.tik.1201@example.com exists on dev, with no trip.

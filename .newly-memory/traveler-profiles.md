---
name: traveler-profiles
description: "Generic onboarding + traveler profiles (kind, age/DOB), starter choice, no prototype defaults in new trips"
metadata:
  node_type: memory
  type: project
  originSessionId: 52f01d94-8041-4742-bba1-96f8e2348220
  modified: 2026-12-01T15:47:08.591Z
---

Dec 2026: new-trip creation is generic. There are no prefilled Prague/Windsor stops, Dec 2026 dates, Dima/Olivia/Dominic or sample bookings. Travelers have a name, a kind (adult/child/baby) and an optional age or birth_date (migration 0008, additive). Setup offers three starters: personal (by age band), basic, or empty. Suggestions are never packed or marked to buy. Family-tab rows open the /traveler sheet to edit or remove a traveler (max 20 per trip). Companion routes never read travelers.
The Prague header painting shows only when a trip's stops include Prague. Other trips and the sign-in screen use hero-travel.jpg (neutral hills and suitcase).

**Why:** the user wants the app usable by any family, with no personal data from the prototype leaking out, and their existing Prague trip kept intact.
**How to apply:** never reintroduce hardcoded names, places or dates in new-trip flows or seeds. Test accounts: qa.onboard.7731@example.com / packtest1234 ("Beach week") and qa.import.1129@example.com / packtest1234 (the Prague trip). Leave the device signed in to the Prague account.

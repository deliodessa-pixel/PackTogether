---
name: selective-sharing
description: How Travel Companions / selective sharing is built and tested (ARUZIM spec)
metadata:
  type: project
---

Travel Companions live in their own tables (share_invites, trip_companions, itinerary_entries, shared_items), never in trip members, so every family route refuses them. Only the trip creator manages sharing (/trips/:id/sharing). Companions read only GET /shared-trips/:id/view; their shared cache is in memory only and is cleared on sign-out.

**Why:** the user's spec says a companion must never gain family permissions and private packing, shopping and documents must stay server-side private.
**How to apply:** keep any new private feature out of routes/shared.ts. Rerun backend/scripts/companion-privacy-test.ts (58 checks) after backend changes.

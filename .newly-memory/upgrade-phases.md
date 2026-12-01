---
name: upgrade-phases
description: "The five-phase \"Family-First\" upgrade plan, its rules, and which phase is done"
metadata:
  node_type: memory
  type: project
  originSessionId: 52f01d94-8041-4742-bba1-96f8e2348220
  modified: 2026-11-29T16:17:50.243Z
---

User asked for a phased upgrade, one phase at a time, each verified before the next:
1. Shared Family Responsibilities: DONE (Nov 2026). Items have an optional responsible traveler (items.responsible_id), the account's "me" is trip_members.traveler_id, there is an assign sheet, filters on Packing and "Who's handling what" on Family.
2. Ready Check. 3. Personalized lists (incl. shared "whole family" essentials). 4. WhatsApp/Notes import. 5. Invitations/templates/referral prep.

**Why:** the user wants every phase tested and reported, with nothing skipped silently and nothing claimed that wasn't verified.
**How to apply:**
- Don't start a phase until the user says go.
- Keep the watercolor design: sage #7A9B7B, cream #F9F3E6, terracotta #C8745A, dusty blue #7FA9C8.
- Never reset trip data. Never add fake completed items, documents or bookings.
- English for now, ready for Hebrew/RTL.
- Approved brand (Dec 2026): TikYarok / תיק ירוק. Slogans exactly: "A trip is not a solo mission!" and "It takes a village. Get yours packing!". Constants live in brand-header.tsx. Owner-supplied logo (Dec 1): assets/images/tikyarok-logo-full.png (T/Y mark + checklist + plane + pin + wordmark); app icon and header logo are its mark cropped without the wordmark (tikyarok-icon-mark.png, logo-tikyarok.png). Internal ids (slug, scheme, package, repo, DB, storage keys) keep old names on purpose. Sign-in art family-packing-draft.jpg is a DRAFT awaiting approval. Little Worlds is a separate Montessori app, never mix them.
- No loud gamification. Promise: "More memories. Less to remember."
- Each report covers changed files, migrations, tests, deploy steps and what is still untested.

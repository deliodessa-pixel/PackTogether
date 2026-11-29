---
name: before-we-go
description: "Trip to-do list (\"Before We Go\") design decisions, built Nov 2026"
metadata:
  node_type: memory
  type: project
  originSessionId: 52f01d94-8041-4742-bba1-96f8e2348220
  modified: 2026-11-29T18:14:06.165Z
---

"Before We Go" is a family-only to-do list per trip, kept apart from packing and shopping. It uses the backend table trip_tasks (migration 0007).
- It has 4 statuses: To Do, In Progress, Done and Not Needed. Progress leaves out Not Needed.
- Old "before_trip" packing items were copied into tasks on the server and stay untouched there. The packing screens hide them.
- Templates are reviewed one by one, none are pre-selected, and they always start as To Do. A template due date is counted back from the trip start and never set earlier than today.
- Reminders are local notifications on one phone only (expo-notifications, which needed a new native build and APK). Permission is asked only when a reminder is turned on.
- A to-do can link to the Wallet or to a document. Example (placeholder) documents are labelled "example".
- Not built yet: Family Ready Check integration, and offline editing (offline is read-only).

**Why:** the user's spec for the ARUZIM to-do feature, Nov 2026.
**How to apply:** Keep task status separate from packed and purchased. Never auto-complete a task. Don't promise offline sync. The Ready Check should read the open and overdue counts from taskStats.

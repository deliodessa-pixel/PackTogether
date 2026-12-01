---
name: travel-wallet
description: "Travel Wallet upgrade (Dec 2026): PDF root cause, entry types, formats, what's verified and not"
metadata:
  node_type: memory
  type: project
  originSessionId: 52f01d94-8041-4742-bba1-96f8e2348220
  modified: 2026-12-01T16:18:48.185Z
---

Wallet entries have four types: file, link, address, note (`entry_type` column, migrations 0009 and 0010). There are 9 categories plus the old ones. The detail sheet is `src/app/wallet-entry.tsx`, the add/edit form is `add-document.tsx`, and server checks are in `backend/api-service/src/lib/wallet-files.ts`.

- **PDF bug root cause:**
  - The server required `%PDF` at byte 0 and trusted the MIME type the phone sent.
  - The Android picker can grey out PDFs reported as octet-stream, so Android now asks for `*/*`.
  - Uploads now send raw bytes with an X-Upload-Meta header; multipart is still accepted for older builds.
- **Formats:** pdf, doc/docx, xls/xlsx, jpg/png/heic, txt, csv. 15 MB limit (MAX_UPLOAD_MB). Executables and macro docx are refused.
- **Files are private:** downloads need a trip member's token, and responses are no-store.
- **To-dos:** a to-do links to an entry through `task.link = "doc:<id>"`. Opening a file never completes a task.

**Why:** the user's spec forbids weakening validation and requires private files.

**How to apply:**
- Keep content-based checks.
- Not yet done:
  - testing on a real Android device;
  - receiving files from Android's share sheet (needs a native share target and a new build);
  - in-app Office preview, which the user ruled out.
- Any sheet built as a formSheet must use KeyboardAwareScrollView. A plain ScrollView rendered its content outside the sheet on iOS.

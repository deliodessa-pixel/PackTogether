-- Existing wallet rows with no stored file and no file name are booking details: show them as notes.
-- Only entry_type changes; titles, details, files and stars stay exactly as they were. Safe to run twice.
UPDATE "api"."documents" SET "entry_type" = 'note'
WHERE "entry_type" = 'file' AND "storage_key" IS NULL AND ("file_name" IS NULL OR "file_name" = '');

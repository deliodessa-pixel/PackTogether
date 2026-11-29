-- Carry the old single status into the separate packed / shopping fields. Safe to run twice.
UPDATE "api"."items" SET "packed" = true WHERE "status" = 'packed';
--> statement-breakpoint
UPDATE "api"."items" SET "shopping" = 'need' WHERE "status" = 'need' AND "shopping" = 'none';
--> statement-breakpoint
UPDATE "api"."items" SET "shopping" = 'bought' WHERE "status" = 'bought' AND "shopping" = 'none';
--> statement-breakpoint
-- The four example bookings the app seeded never had a real file behind them.
UPDATE "api"."documents" SET "placeholder" = true
WHERE "file_name" IN ('Flight_Confirmations.pdf', 'Prague_Hotel_Confirmation.pdf', 'Windsor_Confirmation.pdf', 'Insurance_Policy.pdf')
  AND "file_size" IN ('2.4 MB', '1.1 MB', '1.3 MB', '1.9 MB');

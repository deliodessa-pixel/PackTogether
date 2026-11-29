ALTER TABLE "api"."documents" ADD COLUMN "storage_key" text;--> statement-breakpoint
ALTER TABLE "api"."documents" ADD COLUMN "mime" text;--> statement-breakpoint
ALTER TABLE "api"."trips" ADD COLUMN "plan" text DEFAULT 'pack' NOT NULL;
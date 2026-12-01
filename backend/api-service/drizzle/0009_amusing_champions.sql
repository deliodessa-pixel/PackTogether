ALTER TABLE "api"."documents" ADD COLUMN "entry_type" text DEFAULT 'file' NOT NULL;--> statement-breakpoint
ALTER TABLE "api"."documents" ADD COLUMN "url" text;--> statement-breakpoint
ALTER TABLE "api"."documents" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "api"."documents" ADD COLUMN "map_url" text;--> statement-breakpoint
ALTER TABLE "api"."documents" ADD COLUMN "lat" double precision;--> statement-breakpoint
ALTER TABLE "api"."documents" ADD COLUMN "lng" double precision;--> statement-breakpoint
ALTER TABLE "api"."documents" ADD COLUMN "notes" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "api"."documents" ADD COLUMN "entry_date" text;
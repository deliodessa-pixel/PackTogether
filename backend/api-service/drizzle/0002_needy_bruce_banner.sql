ALTER TABLE "api"."documents" ADD COLUMN "placeholder" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "api"."items" ADD COLUMN "packed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "api"."items" ADD COLUMN "shopping" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "api"."items" ADD COLUMN "notes" text DEFAULT '' NOT NULL;
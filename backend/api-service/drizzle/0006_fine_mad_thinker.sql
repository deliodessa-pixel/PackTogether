CREATE TABLE IF NOT EXISTS "api"."itinerary_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"trip_id" text NOT NULL,
	"title" text NOT NULL,
	"day" text DEFAULT '' NOT NULL,
	"time" text DEFAULT '' NOT NULL,
	"place" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"family_only" boolean DEFAULT false NOT NULL,
	"updated_by" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "api"."share_invites" (
	"id" text PRIMARY KEY NOT NULL,
	"trip_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"label" text DEFAULT '' NOT NULL,
	"host_label" text DEFAULT '' NOT NULL,
	"sections" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"permission" text DEFAULT 'edit' NOT NULL,
	"created_by" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"max_uses" integer DEFAULT 4 NOT NULL,
	"uses" integer DEFAULT 0 NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "api"."shared_items" (
	"id" text PRIMARY KEY NOT NULL,
	"trip_id" text NOT NULL,
	"section" text NOT NULL,
	"name" text NOT NULL,
	"qty" integer DEFAULT 1 NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"responsible" text DEFAULT '' NOT NULL,
	"packed" boolean DEFAULT false NOT NULL,
	"shopping" text DEFAULT 'none' NOT NULL,
	"updated_by" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "api"."trip_companions" (
	"id" text PRIMARY KEY NOT NULL,
	"trip_id" text NOT NULL,
	"user_id" text NOT NULL,
	"display_name" text NOT NULL,
	"invite_id" text NOT NULL,
	"sections" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"permission" text DEFAULT 'edit' NOT NULL,
	"last_seen" timestamp with time zone DEFAULT now() NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "itinerary_entries_trip_idx" ON "api"."itinerary_entries" USING btree ("trip_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "share_invites_token_idx" ON "api"."share_invites" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "share_invites_trip_idx" ON "api"."share_invites" USING btree ("trip_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "shared_items_trip_idx" ON "api"."shared_items" USING btree ("trip_id","section");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "trip_companions_trip_user_idx" ON "api"."trip_companions" USING btree ("trip_id","user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "trip_companions_user_idx" ON "api"."trip_companions" USING btree ("user_id");
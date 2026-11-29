CREATE TABLE IF NOT EXISTS "api"."trip_tasks" (
	"id" text PRIMARY KEY NOT NULL,
	"trip_id" text NOT NULL,
	"title" text NOT NULL,
	"category" text DEFAULT 'other' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"due_date" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'todo' NOT NULL,
	"responsible_id" text,
	"subtasks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"link" text DEFAULT '' NOT NULL,
	"source_item_id" text,
	"created_by" text DEFAULT '' NOT NULL,
	"completed_by" text,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "trip_tasks_trip_idx" ON "api"."trip_tasks" USING btree ("trip_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "trip_tasks_source_item_idx" ON "api"."trip_tasks" USING btree ("source_item_id");
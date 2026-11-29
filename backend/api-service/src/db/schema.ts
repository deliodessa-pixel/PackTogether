import { pgSchema, text, integer, timestamp, jsonb, index, boolean, uniqueIndex } from 'drizzle-orm/pg-core';

// api-service tables live in their own Postgres schema so the auth-service
// (which shares the tenant Neon DB) can migrate without touching api
// tables / sequences, and vice versa. The Worker connects
// with the default search_path; queries against these tables use the
// schema-qualified names emitted by drizzle.
export const apiSchema = pgSchema('api');

export const newlyMeta = apiSchema.table(
  '_newly_meta',
  {
    id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
    project_id: text('project_id').notNull(),
    env: text('env').notNull(),
    template_version: text('template_version').notNull(),
  },
  (table) => ({
    projectIdIdx: index('_newly_meta_project_id_idx').on(table.project_id),
  }),
);

export type NewlyMetaRow = typeof newlyMeta.$inferSelect;
export type NewlyMetaInsert = typeof newlyMeta.$inferInsert;

export const kvEntries = apiSchema.table(
  'kv_entries',
  {
    key: text('key').primaryKey(),
    value: jsonb('value'),
    expires_at: timestamp('expires_at', { withTimezone: true }),
  },
  (table) => ({
    expiresAtIdx: index('kv_entries_expires_at_idx').on(table.expires_at),
  }),
);

export type KvEntriesRow = typeof kvEntries.$inferSelect;
export type KvEntriesInsert = typeof kvEntries.$inferInsert;

// ---- PackTogether ----

export const trips = apiSchema.table('trips', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  start_date: text('start_date').notNull(),
  end_date: text('end_date').notNull(),
  stops: jsonb('stops').notNull().default([]),
  invite_code: text('invite_code').notNull(),
  created_by: text('created_by').notNull(),
  // 'pack' or 'explore'. Every trip gets Explore free for its first 30 days.
  plan: text('plan').notNull().default('pack'),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ codeIdx: uniqueIndex('trips_invite_code_idx').on(t.invite_code) }));

export const tripMembers = apiSchema.table('trip_members', {
  id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
  trip_id: text('trip_id').notNull(),
  user_id: text('user_id').notNull(),
  display_name: text('display_name').notNull(),
  // Which family member (traveler) this account is, so "My responsibilities" knows who "me" is.
  traveler_id: text('traveler_id'),
  last_seen: timestamp('last_seen', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ memberIdx: uniqueIndex('trip_members_trip_user_idx').on(t.trip_id, t.user_id) }));

export const travelers = apiSchema.table('travelers', {
  id: text('id').primaryKey(),
  trip_id: text('trip_id').notNull(),
  name: text('name').notNull(),
  kind: text('kind').notNull().default('adult'),
  position: integer('position').notNull().default(0),
}, (t) => ({ tripIdx: index('travelers_trip_idx').on(t.trip_id) }));

export const items = apiSchema.table('items', {
  id: text('id').primaryKey(),
  trip_id: text('trip_id').notNull(),
  traveler_id: text('traveler_id').notNull(),
  // Who packs it (a traveler on the same trip), apart from who it is for. Null = nobody yet.
  responsible_id: text('responsible_id'),
  category: text('category').notNull(),
  name: text('name').notNull(),
  qty: integer('qty').notNull().default(1),
  status: text('status').notNull().default('not_ready'),
  // Packing and shopping are separate: an item can be bought but not packed yet.
  packed: boolean('packed').notNull().default(false),
  shopping: text('shopping').notNull().default('none'),
  notes: text('notes').notNull().default(''),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ tripIdx: index('items_trip_idx').on(t.trip_id) }));

export const documents = apiSchema.table('documents', {
  id: text('id').primaryKey(),
  trip_id: text('trip_id').notNull(),
  kind: text('kind').notNull(),
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull().default(''),
  lines: jsonb('lines').notNull().default([]),
  file_name: text('file_name'),
  file_size: text('file_size'),
  image: text('image'),
  starred: boolean('starred').notNull().default(false),
  // Example bookings the app seeds: never shown as a real uploaded confirmation.
  placeholder: boolean('placeholder').notNull().default(false),
  // Uploaded file, kept in the private bucket and only served to trip members.
  storage_key: text('storage_key'),
  mime: text('mime'),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ tripIdx: index('documents_trip_idx').on(t.trip_id) }));

export const activity = apiSchema.table('activity', {
  id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
  trip_id: text('trip_id').notNull(),
  actor: text('actor').notNull(),
  verb: text('verb').notNull(),
  subject: text('subject').notNull(),
  kind: text('kind').notNull().default('check'),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ tripIdx: index('activity_trip_idx').on(t.trip_id, t.created_at) }));

import { pgSchema, text, integer, timestamp, jsonb, index, boolean, uniqueIndex, doublePrecision } from 'drizzle-orm/pg-core';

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
  // Optional and family-only: never read by the companion (shared) routes.
  age: integer('age'),
  // YYYY-MM-DD, or null. When set it wins over age.
  birth_date: text('birth_date'),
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
  // What the entry is: an uploaded file, a saved link, an address or a note. Older rows are files
  // or (details only) notes, set once by migration 0010.
  entry_type: text('entry_type').notNull().default('file'),
  url: text('url'),
  address: text('address'),
  map_url: text('map_url'),
  lat: doublePrecision('lat'),
  lng: doublePrecision('lng'),
  notes: text('notes').notNull().default(''),
  /** YYYY-MM-DD, optional: the day the booking or ticket is for. */
  entry_date: text('entry_date'),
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

/**
 * Before We Go: the family's trip to-dos. Family-only: served only through /trips/:id/*
 * (trip_members), never through the companion routes. Separate from items on purpose, so a
 * task's status never mixes with packed or shopping.
 */
export const tripTasks = apiSchema.table('trip_tasks', {
  id: text('id').primaryKey(),
  trip_id: text('trip_id').notNull(),
  title: text('title').notNull(),
  // documents | insurance | connectivity | bookings | transport | home | other
  category: text('category').notNull().default('other'),
  notes: text('notes').notNull().default(''),
  // YYYY-MM-DD, or '' for no due date.
  due_date: text('due_date').notNull().default(''),
  // todo | doing | done | skipped ("Not needed")
  status: text('status').notNull().default('todo'),
  responsible_id: text('responsible_id'),
  // [{ id, title, done }]
  subtasks: jsonb('subtasks').notNull().default([]),
  // '' | 'wallet' | 'doc:<document id>'
  link: text('link').notNull().default(''),
  // The "Before the Trip" packing item this was copied from, so the copy happens once.
  source_item_id: text('source_item_id'),
  created_by: text('created_by').notNull().default(''),
  completed_by: text('completed_by'),
  completed_at: timestamp('completed_at', { withTimezone: true }),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  tripIdx: index('trip_tasks_trip_idx').on(t.trip_id),
  sourceIdx: uniqueIndex('trip_tasks_source_item_idx').on(t.source_item_id),
}));

// ---- Selective Sharing (Travel Companions) ----
// Companions are kept apart from trip_members on purpose: every /trips/:id/* route checks
// trip_members, so a companion can never reach the family's private bundle through it.

/** A limited-access invitation. Only a SHA-256 hash of the code is stored. */
export const shareInvites = apiSchema.table('share_invites', {
  id: text('id').primaryKey(),
  trip_id: text('trip_id').notNull(),
  token_hash: text('token_hash').notNull(),
  // Who it is for ("The Cohens") and how the host family is named to them.
  label: text('label').notNull().default(''),
  host_label: text('host_label').notNull().default(''),
  // Subset of ['itinerary', 'equipment', 'food'].
  sections: jsonb('sections').notNull().default([]),
  // 'edit' or 'view'.
  permission: text('permission').notNull().default('edit'),
  created_by: text('created_by').notNull(),
  expires_at: timestamp('expires_at', { withTimezone: true }).notNull(),
  max_uses: integer('max_uses').notNull().default(4),
  uses: integer('uses').notNull().default(0),
  revoked_at: timestamp('revoked_at', { withTimezone: true }),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  tokenIdx: uniqueIndex('share_invites_token_idx').on(t.token_hash),
  tripIdx: index('share_invites_trip_idx').on(t.trip_id),
}));

/** Someone who accepted a share invite. Their access is exactly `sections` at `permission`. */
export const tripCompanions = apiSchema.table('trip_companions', {
  id: text('id').primaryKey(),
  trip_id: text('trip_id').notNull(),
  user_id: text('user_id').notNull(),
  display_name: text('display_name').notNull(),
  invite_id: text('invite_id').notNull(),
  sections: jsonb('sections').notNull().default([]),
  permission: text('permission').notNull().default('edit'),
  last_seen: timestamp('last_seen', { withTimezone: true }).notNull().defaultNow(),
  joined_at: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  memberIdx: uniqueIndex('trip_companions_trip_user_idx').on(t.trip_id, t.user_id),
  userIdx: index('trip_companions_user_idx').on(t.user_id),
}));

/** The group plan. family_only entries are never sent to companions. */
export const itineraryEntries = apiSchema.table('itinerary_entries', {
  id: text('id').primaryKey(),
  trip_id: text('trip_id').notNull(),
  title: text('title').notNull(),
  day: text('day').notNull().default(''),
  time: text('time').notNull().default(''),
  place: text('place').notNull().default(''),
  notes: text('notes').notNull().default(''),
  family_only: boolean('family_only').notNull().default(false),
  updated_by: text('updated_by').notNull().default(''),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ tripIdx: index('itinerary_entries_trip_idx').on(t.trip_id) }));

/** Shared equipment and food lists. Separate from the family's private items table. */
export const sharedItems = apiSchema.table('shared_items', {
  id: text('id').primaryKey(),
  trip_id: text('trip_id').notNull(),
  // 'equipment' or 'food'
  section: text('section').notNull(),
  name: text('name').notNull(),
  qty: integer('qty').notNull().default(1),
  notes: text('notes').notNull().default(''),
  // A person or a family, as free text ("Anna", "The Cohens"). Empty = nobody yet.
  responsible: text('responsible').notNull().default(''),
  packed: boolean('packed').notNull().default(false),
  shopping: text('shopping').notNull().default('none'),
  updated_by: text('updated_by').notNull().default(''),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ tripIdx: index('shared_items_trip_idx').on(t.trip_id, t.section) }));

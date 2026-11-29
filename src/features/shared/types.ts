/** The only three parts of a trip that can ever be shared outside the family. */
export type SharedSection = 'itinerary' | 'equipment' | 'food';
export type SharePermission = 'edit' | 'view';
export type BuyState = 'none' | 'need' | 'bought';

export type PlanEntry = {
  id: string;
  title: string;
  day: string;
  time: string;
  place: string;
  notes: string;
  updated_by: string;
  updated_at: string;
  /** Only sent to the family. */
  family_only?: boolean;
};

export type SharedThing = {
  id: string;
  section: 'equipment' | 'food';
  name: string;
  qty: number;
  notes: string;
  responsible: string;
  packed: boolean;
  shopping: BuyState;
  updated_by: string;
  updated_at: string;
};

/** What the server sends for a shared trip: only the sections this account may see. */
export type SharedView = {
  role: 'family' | 'companion';
  trip: { id: string; name: string; start_date: string; end_date: string };
  me: { name: string; group: string };
  host: string;
  groups: string[];
  sections: SharedSection[];
  canEdit: boolean;
  canManage: boolean;
  itinerary?: PlanEntry[];
  equipment?: SharedThing[];
  food?: SharedThing[];
};

export type SharedTripSummary = {
  tripId: string;
  name: string;
  start: string;
  end: string;
  host: string;
  group: string;
  sections: SharedSection[];
  permission: SharePermission;
};

export type InvitePreview = {
  trip: { name: string; start: string; end: string };
  host: string;
  group: string;
  sections: SharedSection[];
  permission: SharePermission;
  full: boolean;
};

export type ShareInvite = {
  id: string;
  label: string;
  hostLabel: string;
  sections: SharedSection[];
  permission: SharePermission;
  expiresAt: string;
  uses: number;
  maxUses: number;
  createdAt: string;
  state: 'open' | 'revoked' | 'expired' | 'used';
};

export type Companion = {
  id: string;
  name: string;
  group: string;
  sections: SharedSection[];
  permission: SharePermission;
  joinedAt: string;
  lastSeen: string;
};

export type SharingState = { canManage: boolean; invites: ShareInvite[]; companions: Companion[] };

export const SECTION_INFO: Record<SharedSection, { label: string; hint: string; sf: string; ion: string }> = {
  itinerary: { label: 'Shared itinerary', hint: 'Meeting points, activities, group bookings and travel times you choose', sf: 'map', ion: 'map-outline' },
  equipment: { label: 'Shared equipment', hint: 'Gear for the whole group: tent, stove, cooler, games', sf: 'tent', ion: 'bonfire-outline' },
  food: { label: 'Food & snacks', hint: 'What the group eats and who brings or buys it', sf: 'basket', ion: 'basket-outline' },
};
export const SECTION_ORDER: SharedSection[] = ['itinerary', 'equipment', 'food'];

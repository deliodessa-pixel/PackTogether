export type Category = 'clothes' | 'toiletries' | 'medicine' | 'documents' | 'baby' | 'electronics' | 'shopping' | 'before_trip' | 'other';
/** Shopping is tracked apart from packing: an item can be bought but not packed yet. */
export type ShoppingState = 'none' | 'need' | 'bought';
export type DocKind = 'flight' | 'hotel' | 'insurance' | 'car' | 'transport' | 'activity' | 'restaurant' | 'address' | 'other';
/** What a wallet entry holds: an uploaded file, a web link, a place, or a plain note. */
export type EntryType = 'file' | 'link' | 'address' | 'note';
export type TravelerKind = 'adult' | 'child' | 'baby';

export type Stop = { name: string; start: string; end: string; icon: 'city' | 'mountain' };

export type Trip = {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  stops: Stop[];
  invite_code: string;
  created_by: string;
};

/** travelerId: which family member this account said it is (null until they pick). */
export type Member = { userId: string; name: string; lastSeen: string; travelerId?: string | null };
export type Traveler = {
  id: string;
  trip_id: string;
  name: string;
  kind: TravelerKind;
  position: number;
  /** Optional, family-only. A birth date wins over age when both are set. */
  age?: number | null;
  birth_date?: string | null;
};

/** A traveler as the app sends it. `starter` adds suggested items (never packed). */
export type StarterChoice = 'basic' | 'personal' | 'empty';
export type TravelerInput = { name: string; kind: TravelerKind; age?: number | null; birthDate?: string | null };
export type Item = {
  id: string;
  trip_id: string;
  traveler_id: string;
  category: Category;
  name: string;
  qty: number;
  packed: boolean;
  shopping: ShoppingState;
  notes: string;
  /** Who is handling it (a traveler on this trip), separate from who it is for. */
  responsible_id?: string | null;
  updated_at: string;
};
export type TripDocument = {
  id: string;
  trip_id: string;
  kind: DocKind;
  title: string;
  subtitle: string;
  lines: string[];
  file_name: string | null;
  file_size: string | null;
  image: string | null;
  starred: boolean;
  /** An example booking the app added, with no real confirmation behind it. */
  placeholder: boolean;
  /** A real file is stored privately for this document (Explore). */
  has_file?: boolean;
  mime?: string | null;
  /** Missing in a cache saved before entry types existed; read it through entryTypeOf(). */
  entry_type?: EntryType;
  url?: string | null;
  address?: string | null;
  map_url?: string | null;
  lat?: number | null;
  lng?: number | null;
  notes?: string;
  /** YYYY-MM-DD */
  entry_date?: string | null;
  created_at: string;
};
/** The details of a wallet entry the app sends. Only the fields that apply to its type matter. */
export type EntryInput = {
  kind?: DocKind;
  title?: string;
  notes?: string;
  /** YYYY-MM-DD, or null to clear it. */
  date?: string | null;
  url?: string;
  address?: string;
  mapUrl?: string;
  lat?: number | null;
  lng?: number | null;
};
/** What the trip's plan allows, computed by the server. */
export type Access = {
  plan: 'pack' | 'explore';
  trial: boolean;
  trialEndsAt: string;
  canUpload: boolean;
  canOpenFiles: boolean;
  /** The server's upload limit. Older servers didn't send it. */
  maxUploadMb?: number;
};
export type Activity = {
  id: number;
  trip_id: string;
  actor: string;
  verb: string;
  subject: string;
  kind: 'check' | 'edit' | 'buy';
  created_at: string;
};

/** Before We Go: the family's trip to-dos. Separate from packing, never shown to companions. */
export type TaskStatus = 'todo' | 'doing' | 'done' | 'skipped';
export type TaskCategory = 'documents' | 'insurance' | 'connectivity' | 'bookings' | 'transport' | 'home' | 'other';
export type TaskSubtask = { id: string; title: string; done: boolean };
export type Task = {
  id: string;
  trip_id: string;
  title: string;
  category: TaskCategory;
  notes: string;
  /** YYYY-MM-DD, or '' for none. */
  due_date: string;
  status: TaskStatus;
  responsible_id: string | null;
  subtasks: TaskSubtask[];
  /** '' | 'wallet' | 'doc:<document id>' */
  link: string;
  created_by: string;
  completed_by: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};
/** What the app sends when creating or editing a task. */
export type TaskInput = {
  title?: string;
  category?: TaskCategory;
  notes?: string;
  dueDate?: string;
  status?: TaskStatus;
  responsibleId?: string | null;
  subtasks?: (TaskSubtask | string)[];
  link?: string;
};

export type TripBundle = {
  trip: Trip;
  me: string;
  /** The family member this account is: chosen, or matched by name. */
  meTravelerId?: string | null;
  members: Member[];
  travelers: Traveler[];
  items: Item[];
  documents: TripDocument[];
  activity: Activity[];
  access?: Access;
  /** Missing in a cache saved before Before We Go existed. */
  tasks?: Task[];
};

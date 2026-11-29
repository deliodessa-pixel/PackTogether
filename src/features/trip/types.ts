export type Category = 'clothes' | 'toiletries' | 'medicine' | 'documents';
export type ItemStatus = 'packed' | 'need' | 'not_ready' | 'bought';
export type DocKind = 'flight' | 'hotel' | 'insurance' | 'other';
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

export type Member = { userId: string; name: string; lastSeen: string };
export type Traveler = { id: string; trip_id: string; name: string; kind: TravelerKind; position: number };
export type Item = {
  id: string;
  trip_id: string;
  traveler_id: string;
  category: Category;
  name: string;
  qty: number;
  status: ItemStatus;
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
  created_at: string;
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

export type TripBundle = {
  trip: Trip;
  me: string;
  members: Member[];
  travelers: Traveler[];
  items: Item[];
  documents: TripDocument[];
  activity: Activity[];
};

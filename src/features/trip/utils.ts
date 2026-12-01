import type { Category, DocKind, EntryType, Item, Traveler, TravelerKind, TripDocument } from './types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const parts = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return { y: y ?? 2026, m: (m ?? 1) - 1, d: d ?? 1 };
};

/** "Dec 3 – Dec 11, 2026" */
export function formatRange(start: string, end: string, opts: { repeatMonth?: boolean; year?: boolean } = {}) {
  const a = parts(start);
  const b = parts(end);
  const repeat = opts.repeatMonth ?? true;
  const endLabel = a.m === b.m && !repeat ? `${b.d}` : `${MONTHS[b.m]} ${b.d}`;
  return `${MONTHS[a.m]} ${a.d} – ${endLabel}${opts.year === false ? '' : `, ${b.y}`}`;
}

/** "Dec 3 – 6" */
export const shortRange = (start: string, end: string) => formatRange(start, end, { repeatMonth: false, year: false });

/** "Anna, Ben, Mia & Leo" */
export function joinNames(names: string[]) {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

/**
 * Every category a line can land in. "before_trip" is only offered by the importer: the
 * server turns those lines into Before We Go to-dos rather than packing items.
 */
export const ALL_CATEGORIES: { key: Category; label: string; sf: string; ion: string }[] = [
  { key: 'clothes', label: 'Clothes', sf: 'tshirt', ion: 'shirt-outline' },
  { key: 'toiletries', label: 'Toiletries', sf: 'drop', ion: 'water-outline' },
  { key: 'medicine', label: 'Medicine', sf: 'cross.case', ion: 'medkit-outline' },
  { key: 'documents', label: 'Documents', sf: 'doc.text', ion: 'document-text-outline' },
  { key: 'baby', label: 'Baby Essentials', sf: 'stroller', ion: 'happy-outline' },
  { key: 'electronics', label: 'Electronics', sf: 'cable.connector', ion: 'phone-portrait-outline' },
  { key: 'shopping', label: 'Shopping', sf: 'cart', ion: 'cart-outline' },
  { key: 'before_trip', label: 'Before We Go (to-do)', sf: 'checklist', ion: 'list-outline' },
  { key: 'other', label: 'Other', sf: 'square.grid.2x2', ion: 'grid-outline' },
];

/** Packing categories. To-dos live in Before We Go, never in the packing list. */
export const CATEGORIES = ALL_CATEGORIES.filter((c) => c.key !== 'before_trip');

export const categoryLabel = (key: string) => ALL_CATEGORIES.find((c) => c.key === key)?.label ?? 'Other';

export const DOC_KINDS: { key: DocKind; label: string; short: string }[] = [
  { key: 'flight', label: 'Flights', short: 'Flights' },
  { key: 'hotel', label: 'Hotels & Accommodation', short: 'Hotels' },
  { key: 'insurance', label: 'Insurance', short: 'Insurance' },
  { key: 'car', label: 'Car Rental', short: 'Car rental' },
  { key: 'transport', label: 'Transport', short: 'Transport' },
  { key: 'activity', label: 'Activities & Tickets', short: 'Tickets' },
  { key: 'restaurant', label: 'Restaurants', short: 'Restaurants' },
  { key: 'address', label: 'Important Addresses', short: 'Addresses' },
  { key: 'other', label: 'Other', short: 'Other' },
];

export const DOC_FILTERS: { key: DocKind | 'all'; label: string }[] = [{ key: 'all', label: 'All' }, ...DOC_KINDS.map((k) => ({ key: k.key, label: k.short }))];

export const docKindLabel = (kind: string) => DOC_KINDS.find((k) => k.key === kind)?.label ?? 'Other';

/** Older rows and caches have no entry type: a stored file is a file, anything else a note. */
export function entryTypeOf(doc: TripDocument): EntryType {
  if (doc.entry_type) return doc.entry_type;
  return doc.has_file || doc.file_name ? 'file' : 'note';
}

export function docIcon(kind: DocKind, title: string): { sf: string; ion: string } {
  if (kind === 'flight') return { sf: 'airplane', ion: 'airplane-outline' };
  if (kind === 'insurance') return { sf: 'checkmark.shield', ion: 'shield-checkmark-outline' };
  if (kind === 'hotel' && /resort|chalet|mountain/i.test(title)) return { sf: 'mountain.2', ion: 'triangle-outline' };
  if (kind === 'hotel') return { sf: 'bed.double', ion: 'bed-outline' };
  if (kind === 'car') return { sf: 'car', ion: 'car-outline' };
  if (kind === 'transport') return { sf: 'tram', ion: 'train-outline' };
  if (kind === 'activity') return { sf: 'ticket', ion: 'ticket-outline' };
  if (kind === 'restaurant') return { sf: 'fork.knife', ion: 'restaurant-outline' };
  if (kind === 'address') return { sf: 'mappin.and.ellipse', ion: 'location-outline' };
  return { sf: 'doc.text', ion: 'document-text-outline' };
}

export function travelerIcon(kind: TravelerKind): { sf: string; ion: string } {
  if (kind === 'baby') return { sf: 'face.smiling', ion: 'happy-outline' };
  if (kind === 'child') return { sf: 'figure.child', ion: 'person-outline' };
  return { sf: 'person.fill', ion: 'person' };
}

/** Only packed counts toward progress; "need to buy" is counted on its own and overlaps "still to pack". */
export function packStats(items: Item[]) {
  const packed = items.filter((i) => i.packed).length;
  const need = items.filter((i) => i.shopping === 'need').length;
  const total = items.length;
  return { packed, need, toPack: total - packed, total, pct: total ? Math.round((packed / total) * 100) : 0 };
}

/** True when the text contains Hebrew (or Arabic) letters, so it should read right to left. */
export const isRTL = (s: string) => /[\u0590-\u05FF\u0600-\u06FF]/.test(s);

export function travelerName(travelers: Traveler[], id: string) {
  return travelers.find((t) => t.id === id)?.name ?? '';
}

export function timeLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return sameDay ? t : `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

export function isOnline(lastSeen: string) {
  return Date.now() - new Date(lastSeen).getTime() < 2 * 60 * 1000;
}

/** Whole years on a day (YYYY-MM-DD; today when omitted), from a birth date, else the stored age. */
export function travelerAge(t: { age?: number | null; birth_date?: string | null }, on?: string): number | null {
  const b = t.birth_date;
  if (b && /^\d{4}-\d{2}-\d{2}$/.test(b)) {
    const ref = on && /^\d{4}-\d{2}-\d{2}$/.test(on) ? on : new Date().toISOString().slice(0, 10);
    const [by, bm, bd] = b.split('-').map(Number) as [number, number, number];
    const [y, m, d] = ref.split('-').map(Number) as [number, number, number];
    const age = y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
    if (age >= 0) return age;
  }
  return typeof t.age === 'number' ? t.age : null;
}

const KIND_LABEL: Record<TravelerKind, string> = { adult: 'Adult', child: 'Child', baby: 'Baby' };

/** "Child · 7" or "Adult". */
export function travelerSummary(t: { kind: TravelerKind; age?: number | null; birth_date?: string | null }, on?: string) {
  const age = travelerAge(t, on);
  return age === null ? KIND_LABEL[t.kind] : `${KIND_LABEL[t.kind]} · ${age === 0 ? 'under 1' : age}`;
}

/** Right-to-left text input style for Hebrew or Arabic, else nothing. */
export const rtlInput = (s: string) => (isRTL(s) ? ({ writingDirection: 'rtl', textAlign: 'right' } as const) : undefined);

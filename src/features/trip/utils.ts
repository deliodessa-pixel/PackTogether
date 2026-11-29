import type { Category, DocKind, Item, Traveler, TravelerKind } from './types';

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

/** "Anna, Dima, Olivia & Dominic" */
export function joinNames(names: string[]) {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

export const CATEGORIES: { key: Category; label: string; sf: string; ion: string }[] = [
  { key: 'clothes', label: 'Clothes', sf: 'tshirt', ion: 'shirt-outline' },
  { key: 'toiletries', label: 'Toiletries', sf: 'drop', ion: 'water-outline' },
  { key: 'medicine', label: 'Medicine', sf: 'cross.case', ion: 'medkit-outline' },
  { key: 'documents', label: 'Documents', sf: 'doc.text', ion: 'document-text-outline' },
];

export const DOC_FILTERS: { key: DocKind | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'flight', label: 'Flights' },
  { key: 'hotel', label: 'Hotels' },
  { key: 'insurance', label: 'Insurance' },
  { key: 'other', label: 'Other' },
];

export function docIcon(kind: DocKind, title: string): { sf: string; ion: string } {
  if (kind === 'flight') return { sf: 'airplane', ion: 'airplane-outline' };
  if (kind === 'insurance') return { sf: 'checkmark.shield', ion: 'shield-checkmark-outline' };
  if (kind === 'hotel' && /resort|chalet|mountain/i.test(title)) return { sf: 'mountain.2', ion: 'triangle-outline' };
  if (kind === 'hotel') return { sf: 'bed.double', ion: 'bed-outline' };
  return { sf: 'doc.text', ion: 'document-text-outline' };
}

export function travelerIcon(kind: TravelerKind): { sf: string; ion: string } {
  if (kind === 'baby') return { sf: 'face.smiling', ion: 'happy-outline' };
  if (kind === 'child') return { sf: 'figure.child', ion: 'person-outline' };
  return { sf: 'person.fill', ion: 'person' };
}

/** packed and bought both count as done; bought just still needs to go in the bag. */
export function packStats(items: Item[]) {
  const packed = items.filter((i) => i.status === 'packed').length;
  const need = items.filter((i) => i.status === 'need').length;
  const total = items.length;
  return { packed, need, toPack: total - packed - need, total, pct: total ? Math.round((packed / total) * 100) : 0 };
}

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

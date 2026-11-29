import type { Task, TaskCategory, TaskStatus, Traveler } from '@/features/trip/types';

export const TASK_CATEGORIES: { key: TaskCategory; label: string; sf: string; ion: string }[] = [
  { key: 'documents', label: 'Documents', sf: 'doc.text', ion: 'document-text-outline' },
  { key: 'insurance', label: 'Insurance', sf: 'checkmark.shield', ion: 'shield-checkmark-outline' },
  { key: 'connectivity', label: 'Phone & Data', sf: 'simcard', ion: 'cellular-outline' },
  { key: 'bookings', label: 'Bookings', sf: 'ticket', ion: 'ticket-outline' },
  { key: 'transport', label: 'Getting Around', sf: 'car', ion: 'car-outline' },
  { key: 'home', label: 'Home', sf: 'house', ion: 'home-outline' },
  { key: 'other', label: 'Other', sf: 'square.grid.2x2', ion: 'grid-outline' },
];
export const taskCategory = (key: string) => TASK_CATEGORIES.find((c) => c.key === key) ?? TASK_CATEGORIES[TASK_CATEGORIES.length - 1];

export const TASK_STATUSES: { key: TaskStatus; label: string }[] = [
  { key: 'todo', label: 'To Do' },
  { key: 'doing', label: 'In Progress' },
  { key: 'done', label: 'Done' },
  { key: 'skipped', label: 'Not Needed' },
];
export const statusLabel = (s: TaskStatus) => TASK_STATUSES.find((x) => x.key === s)?.label ?? 'To Do';

export const isOpen = (t: Task) => t.status === 'todo' || t.status === 'doing';

/** Local YYYY-MM-DD for a date (not UTC, so "today" is the family's today). */
export function ymd(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function fromYmd(s: string) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
}
export function addDays(s: string, n: number) {
  const d = fromYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
}

export const isOverdue = (t: Task, today = ymd(new Date())) => isOpen(t) && !!t.due_date && t.due_date < today;

/** Progress leaves out Not Needed: done out of everything still worth doing. */
export function taskStats(tasks: Task[]) {
  const counted = tasks.filter((t) => t.status !== 'skipped');
  const done = counted.filter((t) => t.status === 'done').length;
  const open = tasks.filter(isOpen).length;
  const overdue = tasks.filter((t) => isOverdue(t)).length;
  const total = counted.length;
  return { done, open, overdue, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

export type TaskFilter = 'upcoming' | 'overdue' | 'completed' | 'all';
export const TASK_FILTERS: { key: TaskFilter; label: string }[] = [
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'completed', label: 'Completed' },
  { key: 'all', label: 'All' },
];

/** Upcoming = still open and not late. Completed = Done or Not Needed. */
export function filterTasks(tasks: Task[], f: TaskFilter) {
  const today = ymd(new Date());
  const list =
    f === 'upcoming' ? tasks.filter((t) => isOpen(t) && !isOverdue(t, today))
    : f === 'overdue' ? tasks.filter((t) => isOverdue(t, today))
    : f === 'completed' ? tasks.filter((t) => !isOpen(t))
    : tasks;
  return sortTasks(list);
}

/** Open first, then by due date (undated last), then oldest first. */
export function sortTasks(tasks: Task[]) {
  const rank = (t: Task) => (isOpen(t) ? 0 : 1);
  return [...tasks].sort((a, b) =>
    rank(a) - rank(b)
    || (a.due_date || '9999').localeCompare(b.due_date || '9999')
    || a.created_at.localeCompare(b.created_at));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const shortDate = (s: string) => {
  const d = fromYmd(s);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
};

/** "Due today", "Due tomorrow", "Due Dec 3", "2 days late". */
export function dueLabel(t: Task) {
  if (!t.due_date) return '';
  const today = ymd(new Date());
  if (t.due_date === today) return 'Due today';
  if (t.due_date === addDays(today, 1)) return 'Due tomorrow';
  if (isOverdue(t, today)) {
    const days = Math.round((fromYmd(today).getTime() - fromYmd(t.due_date).getTime()) / 86400000);
    return days === 1 ? '1 day late' : `${days} days late`;
  }
  return `Due ${shortDate(t.due_date)}`;
}

export const personName = (travelers: Traveler[], id: string | null) => (id ? travelers.find((p) => p.id === id)?.name ?? '' : '');

/** Starter to-dos the family reviews before any are added. Nothing here is ever pre-completed. */
export type TaskTemplate = { key: string; title: string; category: TaskCategory; notes?: string; link?: 'wallet'; daysBefore?: number; subtasks?: string[] };
export const TASK_TEMPLATES: TaskTemplate[] = [
  { key: 'insurance', title: 'Buy travel insurance', category: 'insurance', daysBefore: 21, subtasks: ['Compare quotes', 'Check medical cover for everyone', 'Pay and save the policy'] },
  { key: 'policy', title: 'Add the insurance policy to the Wallet', category: 'insurance', link: 'wallet', daysBefore: 14 },
  { key: 'passports', title: 'Check passports are valid', category: 'documents', notes: 'Many countries ask for 6 months left after you return.', daysBefore: 30 },
  { key: 'esim', title: 'Set up eSIM or roaming', category: 'connectivity', daysBefore: 3 },
  { key: 'maps', title: 'Download offline maps', category: 'connectivity', daysBefore: 2 },
  { key: 'checkin', title: 'Online check-in', category: 'bookings', notes: 'Usually opens 24–48 hours before the flight.', daysBefore: 1 },
  { key: 'tickets', title: 'Print or save boarding passes', category: 'documents', link: 'wallet', daysBefore: 1 },
  { key: 'hotel', title: 'Confirm hotel booking', category: 'bookings', daysBefore: 7 },
  { key: 'car', title: 'Book the rental car', category: 'transport', daysBefore: 14 },
  { key: 'idp', title: 'Get an International Driving Permit', category: 'transport', daysBefore: 21 },
  { key: 'activities', title: 'Book activities and tickets', category: 'bookings', daysBefore: 10 },
  { key: 'home', title: 'Get the house ready', category: 'home', daysBefore: 0, subtasks: ['Water the plants', 'Take out the trash', 'Unplug appliances', 'Lock windows'] },
];

/** A template's due date, counted back from the trip's first day, never earlier than today. */
export function templateDue(t: TaskTemplate, tripStart: string) {
  if (t.daysBefore === undefined || !tripStart) return '';
  const d = addDays(tripStart, -t.daysBefore);
  const today = ymd(new Date());
  return d < today ? today : d;
}

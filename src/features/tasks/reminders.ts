import { Platform } from 'react-native';

import { storage } from '@/lib/storage';

/**
 * Before We Go reminders are local notifications scheduled on this phone only. Which task has
 * which scheduled notification is kept in MMKV, so a reminder can be moved or cancelled.
 *
 * expo-notifications is loaded lazily: a build made before it was added has no native module,
 * and then reminders say they are unavailable instead of crashing the app.
 */
type Notifs = typeof import('expo-notifications');
let mod: Notifs | null | undefined;
function notifs(): Notifs | null {
  if (mod !== undefined) return mod;
  if (Platform.OS === 'web') return (mod = null);
  try {
    mod = require('expo-notifications') as Notifs;
    mod.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
  } catch {
    mod = null;
  }
  return mod;
}

const KEY = 'task-reminders';
type Saved = Record<string, { id: string; at: string }>;
const read = (): Saved => {
  try {
    return JSON.parse(storage.getString(KEY) ?? '{}') as Saved;
  } catch {
    return {};
  }
};
const write = (s: Saved) => storage.set(KEY, JSON.stringify(s));

/** When this phone will remind about a task (ISO), or null. Past reminders count as none. */
export function reminderFor(taskId: string): Date | null {
  const r = read()[taskId];
  if (!r) return null;
  const at = new Date(r.at);
  return at.getTime() > Date.now() ? at : null;
}

export const remindersAvailable = () => notifs() !== null;

export type ReminderResult = { ok: true } | { ok: false; reason: 'denied' | 'unavailable' | 'past' };

/** Asks for permission only here, when someone turns a reminder on. */
export async function setReminder(taskId: string, title: string, at: Date): Promise<ReminderResult> {
  const N = notifs();
  if (!N) return { ok: false, reason: 'unavailable' };
  if (at.getTime() <= Date.now() + 30_000) return { ok: false, reason: 'past' };
  try {
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync('reminders', { name: 'Trip reminders', importance: N.AndroidImportance.DEFAULT });
    }
    let perm = await N.getPermissionsAsync();
    if (!perm.granted && perm.canAskAgain) perm = await N.requestPermissionsAsync();
    if (!perm.granted) return { ok: false, reason: 'denied' };

    await cancelReminder(taskId);
    const id = await N.scheduleNotificationAsync({
      content: { title: 'Before We Go', body: title, data: { taskId } },
      trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: at, channelId: 'reminders' },
    });
    write({ ...read(), [taskId]: { id, at: at.toISOString() } });
    return { ok: true };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}

export async function cancelReminder(taskId: string) {
  const saved = read();
  const r = saved[taskId];
  if (!r) return;
  delete saved[taskId];
  write(saved);
  try {
    await notifs()?.cancelScheduledNotificationAsync(r.id);
  } catch {}
}

/** Drops reminders for tasks that were completed or removed (by anyone in the family). */
export function pruneReminders(openTaskIds: Set<string>) {
  for (const id of Object.keys(read())) if (!openTaskIds.has(id)) cancelReminder(id);
}

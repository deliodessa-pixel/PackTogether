import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useTripStore } from '../store/trip-store';
import type { Task, TripBundle } from '../types';

/** Pull the shared trip now, every few seconds while the app is open, and on return. */
export function useTripSync(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const refresh = useTripStore.getState().refresh;
    refresh();
    const id = setInterval(() => {
      if (AppState.currentState === 'active') refresh();
    }, 6000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [enabled]);
}

/**
 * Old "Before the Trip" packing items are kept untouched on the server (they were copied
 * into Before We Go), so packing screens never show them. Cached per bundle so the selector
 * hands back the same object until the data changes.
 */
let lastIn: TripBundle | null = null;
let lastOut: TripBundle | null = null;
function packingOnly(d: TripBundle | null) {
  if (d === lastIn) return lastOut;
  lastIn = d;
  lastOut = d && d.items.some((i) => i.category === 'before_trip') ? { ...d, items: d.items.filter((i) => i.category !== 'before_trip') } : d;
  return lastOut;
}

export function useTrip() {
  return useTripStore((s) => packingOnly(s.data));
}

const NO_TASKS: Task[] = [];
/** The family's Before We Go to-dos (empty for a cache saved before they existed). */
export function useTasks() {
  return useTripStore((s) => s.data?.tasks ?? NO_TASKS);
}

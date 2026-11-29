import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useTripStore } from '../store/trip-store';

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

export function useTrip() {
  return useTripStore((s) => s.data);
}

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { apiCall } from '@/lib/api';
import { zustandStorage } from '@/lib/storage';
import type { Item, ItemStatus, TripBundle, TripDocument } from '../types';

type TripState = {
  /** The last trip the server sent, cached on the phone so it opens instantly. */
  data: TripBundle | null;
  /** True once /trips/mine answered this launch. */
  checked: boolean;
  lastSync: number | null;
  syncError: string | null;
  refresh: () => Promise<void>;
  createTrip: (body: { name: string; startDate: string; endDate: string; displayName: string; travelers: string[] }) => Promise<void>;
  joinTrip: (code: string, displayName: string) => Promise<void>;
  setItemStatus: (item: Item, status: ItemStatus) => Promise<void>;
  addItem: (body: { travelerId: string; category: string; name: string; qty: number; status: ItemStatus }) => Promise<void>;
  deleteItem: (id: string) => Promise<void>;
  addTraveler: (name: string, kind: string) => Promise<void>;
  updateTrip: (body: { name?: string; startDate?: string; endDate?: string }) => Promise<void>;
  addDocument: (body: { kind: string; title: string; details: string; fileName: string }) => Promise<void>;
  toggleStar: (doc: TripDocument) => Promise<void>;
  deleteDocument: (id: string) => Promise<void>;
  reset: () => void;
};

const readError = (e: unknown) => {
  const msg = e instanceof Error ? e.message : String(e);
  const json = msg.match(/\{.*\}$/)?.[0];
  if (json) {
    try {
      const parsed = JSON.parse(json) as { error?: string };
      if (parsed.error && parsed.error.includes(' ')) return parsed.error;
    } catch {}
  }
  return msg.includes('Network request failed') ? 'No connection. Changes will sync when you are back online.' : 'Could not reach the trip. Try again.';
};

export const useTripStore = create<TripState>()(
  persist(
    (set, get) => {
      /** Send a change and adopt the server's answer as the new truth. */
      const send = async (path: string, method: string, body?: unknown) => {
        const tripId = get().data?.trip.id;
        if (!tripId) return;
        try {
          const next = await apiCall<TripBundle>(`/trips/${tripId}${path}`, {
            method,
            body: body === undefined ? undefined : JSON.stringify(body),
          });
          set({ data: next, lastSync: Date.now(), syncError: null });
        } catch (e) {
          set({ syncError: readError(e) });
          throw e;
        }
      };

      return {
        data: null,
        checked: false,
        lastSync: null,
        syncError: null,

        refresh: async () => {
          try {
            const res = await apiCall<TripBundle | { trip: null }>('/trips/mine');
            set({ data: res.trip ? (res as TripBundle) : null, checked: true, lastSync: Date.now(), syncError: null });
          } catch (e) {
            set({ checked: true, syncError: readError(e) });
          }
        },

        createTrip: async (body) => {
          const next = await apiCall<TripBundle>('/trips', { method: 'POST', body: JSON.stringify(body) });
          set({ data: next, lastSync: Date.now(), syncError: null });
        },

        joinTrip: async (code, displayName) => {
          try {
            const next = await apiCall<TripBundle>('/trips/join', { method: 'POST', body: JSON.stringify({ code, displayName }) });
            set({ data: next, lastSync: Date.now(), syncError: null });
          } catch (e) {
            throw new Error(readError(e));
          }
        },

        setItemStatus: async (item, status) => {
          // Optimistic: the tick lands instantly, the server confirms.
          const data = get().data;
          if (data) {
            set({ data: { ...data, items: data.items.map((i) => (i.id === item.id ? { ...i, status } : i)) } });
          }
          try {
            await send(`/items/${item.id}`, 'PATCH', { status });
          } catch {
            const d = get().data;
            if (d) set({ data: { ...d, items: d.items.map((i) => (i.id === item.id ? { ...i, status: item.status } : i)) } });
          }
        },

        addItem: (body) => send('/items', 'POST', body),
        deleteItem: async (id) => {
          const data = get().data;
          if (data) set({ data: { ...data, items: data.items.filter((i) => i.id !== id) } });
          await send(`/items/${id}`, 'DELETE').catch(() => get().refresh());
        },
        addTraveler: (name, kind) => send('/travelers', 'POST', { name, kind }),
        updateTrip: (body) => send('/info', 'PATCH', body),
        addDocument: (body) => send('/documents', 'POST', body),
        toggleStar: async (doc) => {
          const data = get().data;
          if (data) set({ data: { ...data, documents: data.documents.map((d) => (d.id === doc.id ? { ...d, starred: !doc.starred } : d)) } });
          await send(`/documents/${doc.id}`, 'PATCH', { starred: !doc.starred }).catch(() => {});
        },
        deleteDocument: (id) => send(`/documents/${id}`, 'DELETE'),
        reset: () => set({ data: null, checked: false, lastSync: null, syncError: null }),
      };
    },
    {
      name: 'trip',
      storage: createJSONStorage(() => zustandStorage),
      partialize: (s) => ({ data: s.data, lastSync: s.lastSync }),
    },
  ),
);

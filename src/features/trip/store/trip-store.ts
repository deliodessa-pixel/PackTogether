import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { apiCall } from '@/lib/api';
import { type PickedFile, uploadFile } from '../wallet/files';
import { zustandStorage } from '@/lib/storage';
import type { EntryInput, Item, ShoppingState, Task, TaskInput, TaskSubtask, TravelerInput, StarterChoice, TripBundle, TripDocument } from '../types';

export type ImportAdd = { travelerId: string; category: string; name: string; qty: number; packed: boolean; shopping: ShoppingState; notes: string };
export type ImportMerge = { id: string; qty?: number; packed?: boolean; shopping?: ShoppingState; notes?: string };

type TripState = {
  /** The last trip the server sent, cached on the phone so it opens instantly. */
  data: TripBundle | null;
  /** True once /trips/mine answered this launch. */
  checked: boolean;
  lastSync: number | null;
  syncError: string | null;
  refresh: () => Promise<void>;
  createTrip: (body: { name: string; startDate: string; endDate: string; displayName: string; travelers: TravelerInput[]; starter: StarterChoice }) => Promise<void>;
  joinTrip: (code: string, displayName: string) => Promise<void>;
  /** Pack or unpack, and/or change the shopping state. Optimistic. */
  updateItem: (item: Item, patch: { packed?: boolean; shopping?: ShoppingState }) => Promise<void>;
  /** Choose who handles an item, or null for no one. Never touches packed or shopping. Optimistic. */
  assignItem: (item: Item, responsibleId: string | null) => Promise<void>;
  /** Tell the trip which family member this account is. */
  setMe: (travelerId: string | null) => Promise<void>;
  addItem: (body: { travelerId: string; category: string; name: string; qty: number; packed: boolean; shopping: ShoppingState; notes: string; responsibleId?: string | null }) => Promise<void>;
  importItems: (body: { add: ImportAdd[]; merge: ImportMerge[] }) => Promise<void>;
  deleteItem: (id: string) => Promise<void>;
  addTraveler: (body: TravelerInput & { starter?: StarterChoice }) => Promise<void>;
  /** Only the fields sent change. `starter` adds suggestions they don't already have. */
  updateTraveler: (id: string, body: Partial<TravelerInput> & { starter?: StarterChoice }) => Promise<void>;
  removeTraveler: (id: string) => Promise<void>;
  updateTrip: (body: { name?: string; startDate?: string; endDate?: string }) => Promise<void>;
  /** Saves a link, an address or a note. Throws a readable Error when it isn't saved. */
  addEntry: (body: EntryInput & { type: 'link' | 'address' | 'note' }) => Promise<void>;
  /** Uploads a file into the trip's private wallet. Throws a readable Error when it isn't saved. */
  uploadDocument: (body: EntryInput & { file: PickedFile }) => Promise<void>;
  /** Edits an entry's details (or a file's name). The stored file itself never changes. */
  updateDocument: (id: string, body: EntryInput & { fileName?: string }) => Promise<void>;
  toggleStar: (doc: TripDocument) => Promise<void>;
  deleteDocument: (id: string) => Promise<void>;
  /** Before We Go. Each throws an Error with a readable message when it is not saved. */
  addTask: (body: TaskInput) => Promise<Task | undefined>;
  addTasks: (list: TaskInput[]) => Promise<void>;
  /** Optimistic; rolls back and throws if the server refuses or is unreachable. */
  updateTask: (task: Task, patch: TaskInput) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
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
  return msg.includes('Network request failed') ? 'No connection. This change wasn’t saved. Try again when you’re back online.' : 'Could not reach the trip. Try again.';
};

/** Maps what the app sends to the columns it shows, for optimistic task edits. */
const taskPatchToRow = (p: TaskInput): Partial<Task> => {
  const r: Partial<Task> = {};
  if (p.title !== undefined) r.title = p.title;
  if (p.category !== undefined) r.category = p.category;
  if (p.notes !== undefined) r.notes = p.notes;
  if (p.dueDate !== undefined) r.due_date = p.dueDate;
  if (p.status !== undefined) r.status = p.status;
  if (p.responsibleId !== undefined) r.responsible_id = p.responsibleId;
  if (p.link !== undefined) r.link = p.link;
  if (p.subtasks !== undefined) r.subtasks = p.subtasks.filter((s): s is TaskSubtask => typeof s !== 'string');
  return r;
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
          try {
            const next = await apiCall<TripBundle>('/trips', { method: 'POST', body: JSON.stringify(body) });
            set({ data: next, lastSync: Date.now(), syncError: null });
          } catch (e) {
            throw new Error(readError(e));
          }
        },

        joinTrip: async (code, displayName) => {
          try {
            const next = await apiCall<TripBundle>('/trips/join', { method: 'POST', body: JSON.stringify({ code, displayName }) });
            set({ data: next, lastSync: Date.now(), syncError: null });
          } catch (e) {
            throw new Error(readError(e));
          }
        },

        updateItem: async (item, patch) => {
          // Optimistic: the tick lands instantly, the server confirms.
          const data = get().data;
          if (data) {
            set({ data: { ...data, items: data.items.map((i) => (i.id === item.id ? { ...i, ...patch } : i)) } });
          }
          try {
            await send(`/items/${item.id}`, 'PATCH', patch);
          } catch {
            const d = get().data;
            if (d) set({ data: { ...d, items: d.items.map((i) => (i.id === item.id ? { ...i, packed: item.packed, shopping: item.shopping } : i)) } });
          }
        },

        assignItem: async (item, responsibleId) => {
          const data = get().data;
          if (data) set({ data: { ...data, items: data.items.map((i) => (i.id === item.id ? { ...i, responsible_id: responsibleId } : i)) } });
          try {
            await send(`/items/${item.id}`, 'PATCH', { responsibleId });
          } catch {
            const d = get().data;
            if (d) set({ data: { ...d, items: d.items.map((i) => (i.id === item.id ? { ...i, responsible_id: item.responsible_id ?? null } : i)) } });
          }
        },
        setMe: async (travelerId) => {
          const data = get().data;
          if (data) set({ data: { ...data, meTravelerId: travelerId } });
          await send('/me', 'PATCH', { travelerId }).catch(() => get().refresh());
        },
        addItem: (body) => send('/items', 'POST', body),
        importItems: (body) => send('/items/import', 'POST', body),
        deleteItem: async (id) => {
          const data = get().data;
          if (data) set({ data: { ...data, items: data.items.filter((i) => i.id !== id) } });
          await send(`/items/${id}`, 'DELETE').catch(() => get().refresh());
        },
        addTraveler: (body) => send('/travelers', 'POST', body).catch((e) => { throw new Error(readError(e)); }),
        updateTraveler: (id, body) => send(`/travelers/${id}`, 'PATCH', body).catch((e) => { throw new Error(readError(e)); }),
        removeTraveler: (id) => send(`/travelers/${id}`, 'DELETE').catch((e) => { throw new Error(readError(e)); }),
        updateTrip: (body) => send('/info', 'PATCH', body),
        addEntry: (body) => send('/documents', 'POST', body).catch((e) => { throw new Error(readError(e)); }),
        updateDocument: (id, body) => send(`/documents/${id}`, 'PATCH', body).catch((e) => { throw new Error(readError(e)); }),
        uploadDocument: async ({ file, ...fields }) => {
          const tripId = get().data?.trip.id;
          if (!tripId) return;
          const strings: Record<string, string> = {};
          for (const [k, v] of Object.entries(fields)) if (typeof v === 'string') strings[k] = v;
          // uploadFile already throws sentences meant for the person.
          const next = await uploadFile<TripBundle>(`/trips/${tripId}/documents/upload`, strings, file);
          set({ data: next, lastSync: Date.now(), syncError: null });
        },
        toggleStar: async (doc) => {
          const data = get().data;
          if (data) set({ data: { ...data, documents: data.documents.map((d) => (d.id === doc.id ? { ...d, starred: !doc.starred } : d)) } });
          await send(`/documents/${doc.id}`, 'PATCH', { starred: !doc.starred }).catch(() => {});
        },
        deleteDocument: (id) => send(`/documents/${id}`, 'DELETE').catch((e) => { throw new Error(readError(e)); }),

        addTask: async (body) => {
          const before = new Set((get().data?.tasks ?? []).map((t) => t.id));
          try {
            await send('/tasks', 'POST', body);
          } catch (e) {
            throw new Error(readError(e));
          }
          return (get().data?.tasks ?? []).find((t) => !before.has(t.id));
        },
        addTasks: async (list) => {
          try {
            await send('/tasks/batch', 'POST', { tasks: list });
          } catch (e) {
            throw new Error(readError(e));
          }
        },
        updateTask: async (task, patch) => {
          const row = taskPatchToRow(patch);
          const swap = (fn: (t: Task) => Task) => {
            const d = get().data;
            if (d) set({ data: { ...d, tasks: (d.tasks ?? []).map((t) => (t.id === task.id ? fn(t) : t)) } });
          };
          swap((t) => ({ ...t, ...row }));
          try {
            await send(`/tasks/${task.id}`, 'PATCH', patch);
          } catch (e) {
            // Put back only what this edit changed, keeping anything else that synced meanwhile.
            const back: Partial<Task> = {};
            for (const k of Object.keys(row) as (keyof Task)[]) (back as Record<string, unknown>)[k] = task[k];
            swap((t) => ({ ...t, ...back }));
            const msg = readError(e);
            if (msg.includes('removed')) get().refresh();
            throw new Error(msg);
          }
        },
        deleteTask: async (id) => {
          const data = get().data;
          const prev = data?.tasks ?? [];
          if (data) set({ data: { ...data, tasks: prev.filter((t) => t.id !== id) } });
          try {
            await send(`/tasks/${id}`, 'DELETE');
          } catch (e) {
            const d = get().data;
            if (d) set({ data: { ...d, tasks: prev } });
            throw new Error(readError(e));
          }
        },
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

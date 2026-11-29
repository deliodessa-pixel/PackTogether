import { create } from 'zustand';

import { apiCall } from '@/lib/api';
import { storage } from '@/lib/storage';
import type { InvitePreview, SharedTripSummary, SharedView, SharingState } from './types';

/** The server's friendly sentence from an "API error: 403 - {…}", or a plain fallback. */
export function sharedError(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg.includes('Network request failed')) return 'No connection right now. Try again in a moment.';
  const status = Number(msg.match(/API error: (\d+)/)?.[1] ?? 0);
  const json = msg.match(/\{.*\}$/)?.[0];
  let text = '';
  try {
    text = json ? ((JSON.parse(json) as { error?: string }).error ?? '') : '';
  } catch {}
  if (text.includes(' ')) return text;
  if (status === 403) return 'You no longer have access to this shared plan.';
  return 'Something went wrong. Try again.';
}
const lostAccess = (e: unknown) => /API error: 403/.test(e instanceof Error ? e.message : '') && !/view but not change/.test(String(e));

const PENDING = 'pending-companion-code';
/** An invite opened while signed out, kept until they sign in. */
export const pendingInvite = {
  get: () => storage.getString(PENDING) ?? null,
  set: (code: string) => storage.set(PENDING, code),
  clear: () => storage.remove(PENDING),
};

type SharedStore = {
  /**
   * Kept in memory only, never written to the phone, so nothing shared survives a sign-out
   * or a revoked invite.
   */
  views: Record<string, SharedView>;
  mine: SharedTripSummary[];
  /** Set when the server says this account lost access to a trip. */
  lost: Record<string, string>;
  loadMine: () => Promise<void>;
  load: (tripId: string) => Promise<void>;
  /** Sends one change and adopts the server's answer. Throws a friendly message. */
  change: (tripId: string, method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown) => Promise<void>;
  preview: (code: string) => Promise<InvitePreview>;
  accept: (code: string, displayName: string) => Promise<SharedView>;
  leave: (tripId: string) => Promise<void>;
  reset: () => void;
};

export const useSharedStore = create<SharedStore>()((set, get) => {
  const drop = (tripId: string, why: string) => {
    const { [tripId]: _gone, ...views } = get().views;
    set({ views, lost: { ...get().lost, [tripId]: why }, mine: get().mine.filter((t) => t.tripId !== tripId) });
  };
  return {
    views: {},
    mine: [],
    lost: {},
    loadMine: async () => {
      try {
        const r = await apiCall<{ trips: SharedTripSummary[] }>('/shared-trips');
        set({ mine: r.trips });
      } catch {}
    },
    load: async (tripId) => {
      try {
        const v = await apiCall<SharedView>(`/shared-trips/${tripId}/view`);
        set({ views: { ...get().views, [tripId]: v } });
      } catch (e) {
        if (lostAccess(e)) drop(tripId, sharedError(e));
      }
    },
    change: async (tripId, method, path, body) => {
      try {
        const v = await apiCall<SharedView>(`/shared-trips/${tripId}${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
        set({ views: { ...get().views, [tripId]: v } });
      } catch (e) {
        if (lostAccess(e)) drop(tripId, sharedError(e));
        else get().load(tripId);
        throw new Error(sharedError(e));
      }
    },
    preview: async (code) => {
      try {
        return await apiCall<InvitePreview>('/shared-trips/preview', { method: 'POST', body: JSON.stringify({ code }) });
      } catch (e) {
        throw new Error(sharedError(e));
      }
    },
    accept: async (code, displayName) => {
      try {
        const v = await apiCall<SharedView>('/shared-trips/accept', { method: 'POST', body: JSON.stringify({ code, displayName }) });
        const { [v.trip.id]: _was, ...lost } = get().lost;
        set({ views: { ...get().views, [v.trip.id]: v }, lost });
        get().loadMine();
        return v;
      } catch (e) {
        throw new Error(sharedError(e));
      }
    },
    leave: async (tripId) => {
      await apiCall(`/shared-trips/${tripId}/leave`, { method: 'POST', body: '{}' }).catch(() => {});
      const { [tripId]: _gone, ...views } = get().views;
      set({ views, mine: get().mine.filter((t) => t.tripId !== tripId) });
    },
    reset: () => set({ views: {}, mine: [], lost: {} }),
  };
});

/** Family side: who the trip is shared with. Owner-only changes are refused by the server. */
export async function sharingCall(tripId: string, method: string, path = '', body?: unknown) {
  try {
    return await apiCall<SharingState & { code?: string; inviteId?: string }>(`/trips/${tripId}/sharing${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    throw new Error(sharedError(e));
  }
}

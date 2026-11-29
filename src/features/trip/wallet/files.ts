import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { getBearerToken } from '@/lib/api';
import { API_URL } from '@/lib/auth';

import type { TripDocument } from '../types';

export type PickedFile = { uri: string; name: string; mimeType: string; size?: number };

export const MAX_UPLOAD = 15 * 1024 * 1024;
const ALLOWED = ['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp'];

/** The mime type to send, from the picker's answer or the file extension. */
export function fileType(name: string, mime?: string | null) {
  const m = (mime ?? '').toLowerCase();
  if (ALLOWED.includes(m)) return m === 'image/heif' ? 'image/heic' : m;
  const ext = name.split('.').pop()?.toLowerCase();
  const byExt: Record<string, string> = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', heif: 'image/heic', webp: 'image/webp' };
  return (ext && byExt[ext]) || null;
}

/** Multipart upload with the signed-in user's token. The body sets its own content type. */
export async function uploadForm<T>(endpoint: string, fields: Record<string, string>, picked: PickedFile): Promise<T> {
  const token = await getBearerToken();
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  // The picker's copy has a random name; send the one the person saw.
  if (!fields.fileName) form.append('fileName', picked.name);
  const file = new File(picked.uri);
  form.append('file', file as unknown as Blob, picked.name);
  const res = await fetch(`${API_URL}${endpoint}`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: form,
  });
  if (!res.ok) throw new Error(`API error: ${res.status} - ${await res.text()}`);
  return res.json() as Promise<T>;
}

/**
 * Downloads a wallet file over the authenticated route into a private temporary folder, opens
 * the system sheet (view, save to Files, AirDrop, print…), then removes the temporary copy.
 */
export async function openWalletFile(tripId: string, doc: TripDocument) {
  const token = await getBearerToken();
  const dir = new Directory(Paths.cache, 'wallet');
  if (!dir.exists) dir.create({ intermediates: true });
  const safe = (doc.file_name ?? `${doc.title}.pdf`).replace(/[\\/:*?"<>|]+/g, '_');
  const dest = new File(dir, safe);
  if (dest.exists) dest.delete();
  const file = await File.downloadFileAsync(`${API_URL}/trips/${tripId}/documents/${doc.id}/file`, dest, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  try {
    if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing isn’t available on this device.');
    await Sharing.shareAsync(file.uri, { mimeType: doc.mime ?? undefined, dialogTitle: doc.title, UTI: doc.mime === 'application/pdf' ? 'com.adobe.pdf' : undefined });
  } finally {
    // The share sheet has made its own copy by now; nothing stays in the app's cache.
    try {
      if (file.exists) file.delete();
    } catch {}
  }
}

import { fetch } from 'expo/fetch';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { getBearerToken } from '@/lib/api';
import { API_URL } from '@/lib/auth';

import type { TripDocument } from '../types';

export type PickedFile = { uri: string; name: string; mimeType: string; size?: number };

/** Used until the server says otherwise (it sends maxUploadMb with the trip). */
export const DEFAULT_MAX_MB = 15;

/** Every format the wallet takes, by extension. The server checks the bytes either way. */
const FORMATS: Record<string, { mime: string; badge: string; color: string }> = {
  pdf: { mime: 'application/pdf', badge: 'PDF', color: '#C8745A' },
  doc: { mime: 'application/msword', badge: 'DOC', color: '#5F87A8' },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', badge: 'DOC', color: '#5F87A8' },
  xls: { mime: 'application/vnd.ms-excel', badge: 'XLS', color: '#5E8A6E' },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', badge: 'XLS', color: '#5E8A6E' },
  jpg: { mime: 'image/jpeg', badge: 'IMG', color: '#7A9B7B' },
  jpeg: { mime: 'image/jpeg', badge: 'IMG', color: '#7A9B7B' },
  png: { mime: 'image/png', badge: 'IMG', color: '#7A9B7B' },
  heic: { mime: 'image/heic', badge: 'IMG', color: '#7A9B7B' },
  heif: { mime: 'image/heic', badge: 'IMG', color: '#7A9B7B' },
  webp: { mime: 'image/webp', badge: 'IMG', color: '#7A9B7B' },
  txt: { mime: 'text/plain', badge: 'TXT', color: '#8A8172' },
  csv: { mime: 'text/csv', badge: 'CSV', color: '#8A8172' },
};
const BY_MIME: Record<string, string> = Object.fromEntries(Object.entries(FORMATS).reverse().map(([ext, f]) => [f.mime, ext]));
BY_MIME['image/heif'] = 'heic';
BY_MIME['text/comma-separated-values'] = 'csv';
BY_MIME['application/csv'] = 'csv';

export const ACCEPTED_LABEL = 'PDF, Word, Excel, a photo (JPG, PNG, HEIC), text or CSV';

/**
 * What the document picker is asked for. Android's picker filters on the type each app reports,
 * and Downloads or a mail app often reports a real PDF as application/octet-stream, which would
 * grey it out, so Android shows every file and the wallet checks what was chosen.
 */
export const PICKER_TYPES = Platform.OS === 'android' ? ['*/*'] : [...new Set(Object.values(FORMATS).map((f) => f.mime)), 'text/comma-separated-values', 'public.comma-separated-values-text'];

const extOf = (name: string) => /\.([a-z0-9]{1,5})$/i.exec(name.trim())?.[1]?.toLowerCase() ?? '';

/** The badge and colour a wallet file shows, from its stored type or name. */
export function fileBadge(mime?: string | null, name?: string | null) {
  const ext = BY_MIME[(mime ?? '').toLowerCase()] ?? extOf(name ?? '');
  return FORMATS[ext] ?? { mime: '', badge: 'FILE', color: '#8A8172' };
}

/** Shown as a photo in the app; everything else opens in another app. */
export const isImage = (mime?: string | null) => /^image\/(jpeg|png|webp|heic)$/.test(mime ?? '');

/**
 * Checks a picked file before it is sent, so an obvious problem gets an exact answer straight
 * away. Returns null when it looks fine; the server still inspects every byte.
 */
export function precheck(p: { name: string; mimeType?: string | null; size?: number | null }, maxMb: number) {
  const ext = extOf(p.name);
  if (ext && !FORMATS[ext]) {
    if (['exe', 'apk', 'bat', 'cmd', 'msi', 'sh', 'js', 'jar', 'scr', 'com', 'dll', 'app', 'dmg', 'ipa'].includes(ext)) return 'That file is a program, not a document, so it can’t go in the wallet.';
    if (ext === 'zip' || ext === 'rar' || ext === '7z') return 'Archives (.zip) can’t go in the wallet. Unzip it and upload the document inside.';
    return `.${ext} files can’t go in the wallet. Choose ${ACCEPTED_LABEL}.`;
  }
  if (!ext && !BY_MIME[(p.mimeType ?? '').toLowerCase()] && p.mimeType && p.mimeType !== 'application/octet-stream') {
    return `That kind of file can’t go in the wallet. Choose ${ACCEPTED_LABEL}.`;
  }
  if (p.size === 0) return 'That file is empty (0 bytes). Download it again, then upload the new copy.';
  if (p.size && p.size > maxMb * 1024 * 1024) return `That file is over ${maxMb} MB. Try a smaller copy, or save just the pages you need as a PDF.`;
  return null;
}

/** The type to tell the server, from the name first (pickers often guess wrong), then the picker. */
export function fileType(name: string, mime?: string | null) {
  const ext = extOf(name);
  if (FORMATS[ext]) return FORMATS[ext].mime;
  return FORMATS[BY_MIME[(mime ?? '').toLowerCase()] ?? '']?.mime ?? 'application/octet-stream';
}

const hasPdfHeader = (b: Uint8Array) => {
  const n = Math.min(b.length, 1024) - 4;
  for (let i = 0; i < n; i++) if (b[i] === 0x25 && b[i + 1] === 0x50 && b[i + 2] === 0x44 && b[i + 3] === 0x46) return true;
  return false;
};

/** Reads the server's { error } answer into a sentence for the person. */
async function readFailure(res: Response) {
  const body = await res.text().catch(() => '');
  try {
    const j = JSON.parse(body) as { error?: string };
    if (j.error && j.error.includes(' ')) return j.error;
  } catch {}
  if (res.status === 401) return 'You’ve been signed out. Sign in again, then try the upload.';
  if (res.status === 403) return 'Only people on this trip can add files to its wallet.';
  if (res.status === 413) return `That file is too large to upload.`;
  return 'The upload didn’t go through. Check your connection and try again.';
}

/**
 * Sends the file's exact bytes (no multipart repackaging) with its details in a header.
 * The picker's own name and type are never trusted for what the file is: the server reads the
 * bytes. The picker's cache copy is removed afterwards.
 */
export async function uploadFile<T>(endpoint: string, fields: Record<string, string>, picked: PickedFile): Promise<T> {
  const file = new File(picked.uri);
  let bytes: Uint8Array;
  try {
    bytes = await file.bytes();
  } catch {
    throw new Error('Couldn’t read that file on your phone. If it’s in a cloud folder, download it first, then try again.');
  }
  if (bytes.length === 0) throw new Error('That file is empty (0 bytes). Download it again, then upload the new copy.');
  if (extOf(picked.name) === 'pdf' && !hasPdfHeader(bytes)) {
    throw new Error('That file is named .pdf but has no PDF inside. It may be damaged or only partly downloaded. Open it on your phone to check, then save or export it again.');
  }
  const token = await getBearerToken();
  const meta = encodeURIComponent(JSON.stringify({ ...fields, fileName: picked.name, mime: picked.mimeType, size: bytes.length }));
  let res: Response;
  try {
    res = (await fetch(`${API_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'X-Upload-Meta': meta, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: bytes as Uint8Array<ArrayBuffer>,
    })) as unknown as Response;
  } catch {
    throw new Error('No connection. The file wasn’t uploaded. Try again when you’re back online.');
  } finally {
    // Only the picker's private copy; the person's original file is never touched.
    if (picked.uri.includes('/cache/') || picked.uri.includes('/Caches/') || picked.uri.includes('/tmp/')) {
      try {
        if (file.exists) file.delete();
      } catch {}
    }
  }
  if (!res.ok) throw new Error(await readFailure(res));
  return res.json() as Promise<T>;
}

/** Downloads a wallet file with the member's token into a private temporary folder. */
async function download(tripId: string, doc: TripDocument) {
  const token = await getBearerToken();
  const dir = new Directory(Paths.cache, 'wallet');
  if (!dir.exists) dir.create({ intermediates: true });
  const safe = (doc.file_name || `${doc.title}.pdf`).replace(/[\\/:*?"<>|]+/g, '_');
  const dest = new File(dir, safe);
  if (dest.exists) dest.delete();
  return File.downloadFileAsync(`${API_URL}/trips/${tripId}/documents/${doc.id}/file`, dest, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

const UTI: Record<string, string> = {
  'application/pdf': 'com.adobe.pdf',
  'application/msword': 'com.microsoft.word.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'org.openxmlformats.wordprocessingml.document',
  'application/vnd.ms-excel': 'com.microsoft.excel.xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'org.openxmlformats.spreadsheetml.sheet',
  'text/plain': 'public.plain-text',
  'text/csv': 'public.comma-separated-values-text',
  'image/jpeg': 'public.jpeg',
  'image/png': 'public.png',
  'image/heic': 'public.heic',
};

export type FileAction = 'open' | 'save' | 'share';

/**
 * Opens the system sheet for a wallet file. "open" offers the apps that can show it (Files,
 * Word, Excel, a PDF viewer…); "save" lands on Save to Files / Downloads; "share" sends it on.
 * Both platforms reach all three through the same sheet; the temporary copy is removed after.
 */
export async function shareWalletFile(tripId: string, doc: TripDocument, action: FileAction): Promise<'saved' | 'shown'> {
  const file = await download(tripId, doc);
  try {
    if (action === 'save' && Platform.OS === 'android') {
      // A real download on Android: the person picks a folder (Downloads by default) and the
      // file is written there under its own name.
      let folder: Directory;
      try {
        folder = await Directory.pickDirectoryAsync();
      } catch {
        return 'shown'; // they closed the folder picker
      }
      const out = folder.createFile(doc.file_name || doc.title, doc.mime ?? null);
      out.write(await file.bytes());
      return 'saved';
    }
    if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing isn’t available on this device.');
    const title = action === 'save' ? `Save ${doc.file_name ?? doc.title}` : action === 'open' ? `Open ${doc.file_name ?? doc.title} with…` : doc.title;
    await Sharing.shareAsync(file.uri, { mimeType: doc.mime ?? undefined, dialogTitle: title, UTI: UTI[doc.mime ?? ''] });
    return 'shown';
  } finally {
    try {
      if (file.exists) file.delete();
    } catch {}
  }
}


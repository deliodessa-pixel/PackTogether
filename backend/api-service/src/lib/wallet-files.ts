/**
 * What a wallet upload really is, decided from its bytes. The declared mime type and the file
 * name are hints only: Android pickers often report application/octet-stream, and a renamed
 * program must never get in because it is called "ticket.pdf".
 */

/** Per-file upload limit. Change it here (1 to 50) and redeploy; the app reads it from the trip. */
export const MAX_UPLOAD_MB = 15

export type Detected = { mime: string; ext: string; label: string }
export type Verdict = { ok: true; file: Detected } | { ok: false; error: string; reason: string }

export const FORMATS: Record<string, Detected> = {
  pdf: { mime: 'application/pdf', ext: 'pdf', label: 'PDF' },
  jpg: { mime: 'image/jpeg', ext: 'jpg', label: 'JPEG photo' },
  png: { mime: 'image/png', ext: 'png', label: 'PNG image' },
  heic: { mime: 'image/heic', ext: 'heic', label: 'HEIC photo' },
  webp: { mime: 'image/webp', ext: 'webp', label: 'WebP image' },
  doc: { mime: 'application/msword', ext: 'doc', label: 'Word document' },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ext: 'docx', label: 'Word document' },
  xls: { mime: 'application/vnd.ms-excel', ext: 'xls', label: 'Excel spreadsheet' },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ext: 'xlsx', label: 'Excel spreadsheet' },
  txt: { mime: 'text/plain', ext: 'txt', label: 'text file' },
  csv: { mime: 'text/csv', ext: 'csv', label: 'CSV file' },
}

/** Extensions people actually see, mapped to the format they promise. */
const EXT_ALIASES: Record<string, string> = { jpeg: 'jpg', jpe: 'jpg', heif: 'heic', text: 'txt' }

export const ACCEPTED_LIST = 'PDF, Word (doc, docx), Excel (xls, xlsx), photos (JPG, PNG, HEIC), text or CSV'

const CFB = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]

const startsWith = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v)
const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, Math.min(to, b.length)))

/** Finds an ASCII marker within the first `limit` bytes. */
function indexOfAscii(b: Uint8Array, marker: string, limit: number) {
  const end = Math.min(b.length, limit) - marker.length
  outer: for (let i = 0; i <= end; i++) {
    for (let j = 0; j < marker.length; j++) if (b[i + j] !== marker.charCodeAt(j)) continue outer
    return i
  }
  return -1
}

/** Finds a UTF-16LE name (how CFB directory entries are stored) anywhere in the file. */
function hasUtf16(b: Uint8Array, name: string) {
  const end = b.length - name.length * 2
  outer: for (let i = 0; i <= end; i++) {
    for (let j = 0; j < name.length; j++) {
      if (b[i + j * 2] !== name.charCodeAt(j) || b[i + j * 2 + 1] !== 0) continue outer
    }
    return true
  }
  return false
}

/** Names of every entry in a ZIP's central directory, or null when it isn't a readable ZIP. */
function zipEntries(b: Uint8Array): string[] | null {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const min = Math.max(0, b.length - 22 - 65535)
  let eocd = -1
  for (let i = b.length - 22; i >= min; i--) {
    if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 0x05 && b[i + 3] === 0x06) { eocd = i; break }
  }
  if (eocd < 0) return null
  const count = view.getUint16(eocd + 10, true)
  let p = view.getUint32(eocd + 16, true)
  const names: string[] = []
  const dec = new TextDecoder()
  for (let n = 0; n < count && n < 5000; n++) {
    if (p + 46 > b.length || view.getUint32(p, true) !== 0x02014b50) return names.length ? names : null
    const nameLen = view.getUint16(p + 28, true)
    const extraLen = view.getUint16(p + 30, true)
    const commentLen = view.getUint16(p + 32, true)
    names.push(dec.decode(b.subarray(p + 46, p + 46 + nameLen)))
    p += 46 + nameLen + extraLen + commentLen
  }
  return names
}

/** A program or script, whatever it is named. */
function looksExecutable(b: Uint8Array) {
  if (b[0] === 0x4d && b[1] === 0x5a) return true // Windows PE / DOS "MZ"
  if (startsWith(b, [0x7f, 0x45, 0x4c, 0x46])) return true // ELF
  const magic = ((b[0] ?? 0) << 24 | (b[1] ?? 0) << 16 | (b[2] ?? 0) << 8 | (b[3] ?? 0)) >>> 0
  if ([0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe, 0xcafebabe].includes(magic)) return true // Mach-O
  if (b[0] === 0x23 && b[1] === 0x21) return true // "#!" script
  if (startsWith(b, [0x64, 0x65, 0x78, 0x0a])) return true // Android dex
  return false
}

function extOf(name: string) {
  const m = /\.([a-z0-9]{1,5})$/i.exec(name.trim())
  if (!m) return ''
  const e = m[1]!.toLowerCase()
  return EXT_ALIASES[e] ?? e
}

/** Plain text: UTF-8 (BOM optional) with no NUL bytes, or UTF-16 with its BOM. */
function isText(b: Uint8Array) {
  // UTF-16 (how Excel sometimes saves CSV): needs its byte-order mark and whole code units.
  if ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff)) return b.length % 2 === 0
  for (const v of b) if (v === 0) return false
  try {
    new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(b)
    return true
  } catch { return false }
}

const fail = (reason: string, error: string): Verdict => ({ ok: false, reason, error })

/**
 * Decides what the bytes are and whether the name agrees. Returns a message the person can act
 * on when it is refused.
 */
export function inspectUpload(bytes: Uint8Array, fileName: string): Verdict {
  if (!bytes.length) return fail('empty', 'That file is empty (0 bytes). Download it again, then upload the new copy.')
  if (looksExecutable(bytes)) return fail('executable', 'That file is a program, not a document, so it can’t go in the wallet.')

  const ext = extOf(fileName)
  let found: Detected | null = null
  let why = ''

  // PDF: the standard lets "%PDF-" start anywhere in the first 1024 bytes.
  if (indexOfAscii(bytes, '%PDF-', 1024) >= 0) found = FORMATS.pdf!
  else if (startsWith(bytes, [0xff, 0xd8, 0xff])) found = FORMATS.jpg!
  else if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) found = FORMATS.png!
  else if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') found = FORMATS.webp!
  else if (ascii(bytes, 4, 8) === 'ftyp' && /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1|heif)$/.test(ascii(bytes, 8, 12))) found = FORMATS.heic!
  else if (startsWith(bytes, CFB)) {
    // Old Office files, and password-protected new ones, are OLE compound files.
    const word = hasUtf16(bytes, 'WordDocument')
    const excel = hasUtf16(bytes, 'Workbook') || hasUtf16(bytes, 'Book')
    const encrypted = hasUtf16(bytes, 'EncryptedPackage')
    if (word && (ext === 'doc' || !ext)) found = FORMATS.doc!
    else if (excel && (ext === 'xls' || !ext)) found = FORMATS.xls!
    else if (encrypted && (ext === 'docx' || ext === 'xlsx')) found = FORMATS[ext]!
    else if (word) found = FORMATS.doc!
    else if (excel) found = FORMATS.xls!
    else why = 'cfb'
  } else if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    const names = zipEntries(bytes)
    if (!names) why = 'zip-broken'
    else if (!names.includes('[Content_Types].xml')) why = 'zip-plain'
    else if (names.some((n) => /vbaProject\.bin$/i.test(n))) {
      return fail('macro', 'That Office file has macros in it, so it can’t go in the wallet. Save a copy as a normal .docx or .xlsx (or a PDF) and upload that.')
    } else if (names.includes('word/document.xml')) found = FORMATS.docx!
    else if (names.includes('xl/workbook.xml')) found = FORMATS.xlsx!
    else why = 'zip-other'
  } else if ((ext === 'txt' || ext === 'csv') && isText(bytes)) found = FORMATS[ext]!

  if (!found) {
    if (ext === 'pdf') return fail('pdf-no-header', 'That file is named .pdf but has no PDF inside. It may be damaged or only partly downloaded. Open it on your phone to check, then save or export it again.')
    if (ext === 'docx' || ext === 'xlsx' || why.startsWith('zip')) return fail(why || 'office-broken', `That ${ext ? `.${ext} ` : ''}file is damaged or isn’t a real Word or Excel file. Open it and save a fresh copy, or export it as a PDF.`)
    if (ext === 'doc' || ext === 'xls' || why === 'cfb') return fail(why || 'office-broken', `That ${ext ? `.${ext} ` : ''}file is damaged or isn’t a real Word or Excel file. Open it and save a fresh copy, or export it as a PDF.`)
    if (ext === 'txt' || ext === 'csv') return fail('text-binary', `That .${ext} file doesn’t contain plain text. Export it again as text, or as a PDF.`)
    if (['jpg', 'png', 'heic', 'webp'].includes(ext)) return fail('image-broken', 'That photo looks damaged. Try saving it again, or take a screenshot of it instead.')
    return fail('unsupported', `That kind of file isn’t supported. The wallet takes ${ACCEPTED_LIST} files.`)
  }

  // The name must agree with the content, so a photo can't hide behind ".docx" or the reverse.
  const sameFamily = !ext || ext === found.ext || (found.ext === 'txt' && ext === 'csv') || (found.ext === 'csv' && ext === 'txt')
  if (!sameFamily) {
    if (!FORMATS[ext]) return fail('ext-unsupported', `Files ending in .${ext} aren’t supported. The wallet takes ${ACCEPTED_LIST} files.`)
    return fail('ext-mismatch', `That file is named .${ext} but it’s actually a ${found.label}. Rename it to end in .${found.ext} and try again.`)
  }
  return { ok: true, file: found }
}

/** A file name that keeps Hebrew, Cyrillic and spaces but loses path and control characters. */
export function cleanFileName(raw: unknown, fallback: string, ext: string) {
  let name = typeof raw === 'string' ? raw : ''
  name = name.normalize('NFC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/[\\/:*?"<>|]+/g, '_').trim()
  name = name.replace(/^\.+/, '')
  if (!name) name = fallback.replace(/[\\/:*?"<>|]+/g, '_') || 'Document'
  const has = extOf(name)
  if (!has) name = `${name}.${ext}`
  if (name.length > 120) {
    const dot = name.lastIndexOf('.')
    name = name.slice(0, 120 - (name.length - dot)) + name.slice(dot)
  }
  return name
}

/** First bytes as hex, for the server log when a file is refused (never the content itself). */
export const headHex = (b: Uint8Array) => Array.from(b.subarray(0, 16), (v) => v.toString(16).padStart(2, '0')).join(' ')

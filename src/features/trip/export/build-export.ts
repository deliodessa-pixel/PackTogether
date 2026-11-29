import { strToU8, zipSync } from 'fflate';

import type { Item, Traveler, Trip, TripDocument } from '../types';
import { CATEGORIES, formatRange, isRTL } from '../utils';

export type ExportFormat = 'pdf' | 'docx' | 'txt' | 'md' | 'csv';

export type ExportInput = {
  trip: Trip;
  title: string;
  travelers: Traveler[];
  items: Item[];
  includeNotes: boolean;
  /** Only when the person switched it on: booking titles and dates. */
  documents: TripDocument[];
};

const SHOP_LABEL = { none: '', need: 'Need to buy', bought: 'Bought' } as const;

/**
 * Masks anything that looks like a passport, ID or booking number (6+ letters/digits with
 * at least one digit) so a note never leaks one by accident.
 */
export const redact = (s: string) => s.replace(/\b(?=[A-Z0-9-]*\d)[A-Z0-9-]{6,}\b/gi, '••••••');

type Group = { traveler: Traveler; cats: { label: string; items: Item[] }[] };

function group(input: ExportInput): Group[] {
  return input.travelers
    .map((traveler) => ({
      traveler,
      cats: CATEGORIES.map((c) => ({ label: c.label, items: input.items.filter((i) => i.traveler_id === traveler.id && i.category === c.key) })).filter((c) => c.items.length),
    }))
    .filter((g) => g.cats.length);
}

const notesOf = (i: Item, input: ExportInput) => (input.includeNotes && i.notes ? redact(i.notes) : '');
const statusOf = (i: Item) => [i.packed ? 'Packed' : 'Not packed', SHOP_LABEL[i.shopping]].filter(Boolean).join(', ');
const qtyOf = (i: Item) => (i.qty > 1 ? ` ×${i.qty}` : '');
const RLM = '‏';
const dirLine = (s: string) => (isRTL(s) ? RLM + s : s);
const docLine = (d: TripDocument) => [d.title, d.lines[0] || d.subtitle].filter(Boolean).join(' – ');
const header = (input: ExportInput) => `${input.trip.name} · ${formatRange(input.trip.start_date, input.trip.end_date)}`;

function toText(input: ExportInput) {
  const out = [input.title, header(input), ''];
  for (const g of group(input)) {
    out.push(`== ${g.traveler.name} ==`);
    for (const c of g.cats) {
      out.push(c.label);
      for (const i of c.items) {
        const note = notesOf(i, input);
        out.push(dirLine(`  ${i.packed ? '[x]' : '[ ]'} ${i.name}${qtyOf(i)}${i.shopping !== 'none' ? ` (${SHOP_LABEL[i.shopping]})` : ''}${note ? ` – ${note}` : ''}`));
      }
    }
    out.push('');
  }
  if (input.documents.length) out.push('Bookings', ...input.documents.map((d) => `  ${docLine(d)}`));
  return out.join('\n');
}

const mdEsc = (s: string) => s.replace(/([\\`*_[\]#|])/g, '\\$1');

function toMarkdown(input: ExportInput) {
  const out = [`# ${mdEsc(input.title)}`, '', `_${header(input)}_`, ''];
  for (const g of group(input)) {
    out.push(`## ${mdEsc(g.traveler.name)}`, '');
    for (const c of g.cats) {
      out.push(`### ${c.label}`, '');
      for (const i of c.items) {
        const note = notesOf(i, input);
        out.push((`- [${i.packed ? 'x' : ' '}] ${mdEsc(i.name)}${qtyOf(i)}${i.shopping !== 'none' ? ` · **${SHOP_LABEL[i.shopping]}**` : ''}${note ? ` – ${mdEsc(note)}` : ''}`));
      }
      out.push('');
    }
  }
  if (input.documents.length) out.push('## Bookings', '', ...input.documents.map((d) => `- ${mdEsc(docLine(d))}`), '');
  return out.join('\n');
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function toCsv(input: ExportInput) {
  const rows: (string | number)[][] = [['Person', 'Category', 'Item', 'Qty', 'Packed', 'Shopping', 'Notes']];
  for (const g of group(input))
    for (const c of g.cats)
      for (const i of c.items) rows.push([g.traveler.name, c.label, i.name, i.qty, i.packed ? 'Yes' : 'No', SHOP_LABEL[i.shopping] || '—', notesOf(i, input)]);
  // A byte-order mark so Excel opens Hebrew and Russian as UTF-8.
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
}

const html = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function toHtml(input: ExportInput) {
  const sections = group(input)
    .map(
      (g) => `<h2 dir="auto">${html(g.traveler.name)}</h2>${g.cats
        .map(
          (c) => `<h3>${c.label}</h3><table><thead><tr><th class="c"></th><th>Item</th><th class="q">Qty</th><th>Status</th>${input.includeNotes ? '<th>Notes</th>' : ''}</tr></thead><tbody>${c.items
            .map(
              (i) => `<tr><td class="c">${i.packed ? '☑' : '☐'}</td><td dir="auto">${html(i.name)}</td><td class="q">${i.qty}</td><td>${statusOf(i)}</td>${input.includeNotes ? `<td dir="auto">${html(notesOf(i, input))}</td>` : ''}</tr>`,
            )
            .join('')}</tbody></table>`,
        )
        .join('')}`,
    )
    .join('');
  const docs = input.documents.length ? `<h2>Bookings</h2><ul>${input.documents.map((d) => `<li dir="auto">${html(docLine(d))}</li>`).join('')}</ul>` : '';
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  body{font-family:-apple-system,'Helvetica Neue',Roboto,'Noto Sans','Noto Sans Hebrew',Arial,sans-serif;color:#2B2A26;padding:28px;font-size:12px}
  h1{font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:26px;margin:0 0 4px;color:#2F4A3A}
  .sub{color:#7A7468;margin-bottom:18px}
  h2{font-family:Georgia,serif;font-weight:400;font-size:19px;border-bottom:1px solid #E4DDCF;padding-bottom:4px;margin:22px 0 6px;color:#2F4A3A}
  h3{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#7A7468;margin:12px 0 4px}
  table{width:100%;border-collapse:collapse;page-break-inside:auto}tr{page-break-inside:avoid}
  th{text-align:start;font-weight:600;color:#7A7468;font-size:10px;padding:4px 6px;border-bottom:1px solid #E4DDCF}
  td{padding:5px 6px;border-bottom:1px solid #F0EBE1;text-align:start;vertical-align:top}
  td[dir=auto]{unicode-bidi:plaintext}
  .c{width:16px;font-size:14px;color:#2F4A3A}.q{width:34px;text-align:center}
  </style></head><body><h1 dir="auto">${html(input.title)}</h1><div class="sub" dir="auto">${html(header(input))}</div>${sections}${docs}</body></html>`;
}

// ---------- DOCX ----------

const xml = (s: string) => html(s).replace(/'/g, '&apos;');

function para(text: string, opts: { bold?: boolean; size?: number; color?: string } = {}) {
  const rtl = isRTL(text);
  const rPr = `<w:rPr>${opts.bold ? '<w:b/>' : ''}${opts.color ? `<w:color w:val="${opts.color}"/>` : ''}${opts.size ? `<w:sz w:val="${opts.size}"/><w:szCs w:val="${opts.size}"/>` : ''}${rtl ? '<w:rtl/>' : ''}</w:rPr>`;
  return `<w:p><w:pPr>${rtl ? '<w:bidi/><w:jc w:val="right"/>' : ''}<w:spacing w:after="60"/></w:pPr><w:r>${rPr}<w:t xml:space="preserve">${xml(text)}</w:t></w:r></w:p>`;
}

function toDocx(input: ExportInput): Uint8Array {
  const body: string[] = [para(input.title, { bold: true, size: 40, color: '2F4A3A' }), para(header(input), { color: '7A7468' })];
  for (const g of group(input)) {
    body.push(para(g.traveler.name, { bold: true, size: 30, color: '2F4A3A' }));
    for (const c of g.cats) {
      body.push(para(c.label.toUpperCase(), { bold: true, size: 18, color: '7A7468' }));
      for (const i of c.items) {
        const note = notesOf(i, input);
        body.push(para(`${i.packed ? '☑' : '☐'} ${i.name}${qtyOf(i)}${i.shopping !== 'none' ? ` (${SHOP_LABEL[i.shopping]})` : ''}${note ? ` – ${note}` : ''}`));
      }
    }
  }
  if (input.documents.length) {
    body.push(para('Bookings', { bold: true, size: 30, color: '2F4A3A' }));
    for (const d of input.documents) body.push(para(docLine(d)));
  }
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  return zipSync({
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    'word/document.xml': strToU8(doc),
  });
}

export const FORMATS: Record<ExportFormat, { label: string; ext: string; mime: string; uti: string }> = {
  pdf: { label: 'PDF', ext: 'pdf', mime: 'application/pdf', uti: 'com.adobe.pdf' },
  docx: { label: 'Word', ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', uti: 'org.openxmlformats.wordprocessingml.document' },
  txt: { label: 'Text', ext: 'txt', mime: 'text/plain', uti: 'public.plain-text' },
  md: { label: 'Markdown', ext: 'md', mime: 'text/markdown', uti: 'net.daringfireball.markdown' },
  csv: { label: 'CSV', ext: 'csv', mime: 'text/csv', uti: 'public.comma-separated-values-text' },
};

/** The file's contents for every format except PDF, which is printed from toHtml. */
export function buildContents(format: Exclude<ExportFormat, 'pdf'>, input: ExportInput): string | Uint8Array {
  if (format === 'docx') return toDocx(input);
  if (format === 'csv') return toCsv(input);
  if (format === 'md') return toMarkdown(input);
  return toText(input);
}


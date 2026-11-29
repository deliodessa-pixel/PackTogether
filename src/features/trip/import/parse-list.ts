import type { Category, ShoppingState } from '../types';

export type ParsedRow = {
  key: string;
  name: string;
  qty: number;
  category: Category;
  packed: boolean;
  shopping: ShoppingState;
  notes: string;
  /** A person named in the source (CSV "person" column), matched to a traveler later. */
  person?: string;
};

/**
 * Keyword dictionaries, English / Russian / Hebrew. Latin words match whole words (with
 * plurals); a trailing * makes a prefix. Cyrillic and Hebrew entries match as substrings,
 * which copes with endings and Hebrew prefixes (ה, ו, ל).
 */
const DICT: [Category, string[]][] = [
  ['documents', ['passport', 'visa', 'ticket', 'boarding pass', 'insurance', 'id card', 'license', 'licence', 'ehic', 'voucher', 'itinerar*', 'document*', 'паспорт', 'виза', 'визы', 'билет', 'страхов', 'права', 'ваучер', 'документ', 'свидетельств', 'דרכון', 'ויזה', 'כרטיס טיסה', 'כרטיסי טיסה', 'ביטוח', 'רישיון', 'תעודת', 'מסמכ']],
  ['medicine', ['medicine*', 'meds', 'pill*', 'tablets', 'painkiller*', 'ibuprofen', 'paracetamol', 'aspirin', 'nurofen', 'calpol', 'plaster*', 'band-aid*', 'bandage*', 'thermometer', 'syrup', 'vitamin*', 'antihistamine*', 'first aid', 'first-aid', 'inhaler', 'drops', 'лекарств', 'таблет', 'аптечк', 'пластыр', 'бинт', 'градусник', 'термометр', 'сироп', 'витамин', 'нурофен', 'парацетамол', 'ибупрофен', 'капли', 'мазь', 'תרופ', 'כדור', 'אקמול', 'נורופן', 'פלסטר', 'תחבוש', 'מדחום', 'סירופ', 'ויטמינ', 'עזרה ראשונה', 'משחה']],
  ['baby', ['baby', 'diaper*', 'nappy', 'nappies', 'wipes', 'pacifier*', 'dummy', 'dummies', 'bottle*', 'formula', 'stroller', 'pram', 'bib*', 'teether', 'teething', 'onesie*', 'bodysuit*', 'sippy', 'подгуз', 'памперс', 'соск', 'пустыш', 'бутылоч', 'смесь', 'коляск', 'слюнявч', 'малыш', 'для ребенка', 'для ребёнка', 'חיתול', 'מוצץ', 'מוצצים', 'בקבוק', 'תמ"ל', 'עגלה', 'סינר', 'מגבונ', 'תינוק']],
  ['electronics', ['charger*', 'cable*', 'phone*', 'power bank', 'powerbank', 'adapter*', 'adaptor*', 'headphone*', 'earphone*', 'earbuds', 'airpods', 'laptop*', 'ipad*', 'tablet', 'camera*', 'kindle', 'battery', 'batteries', 'usb', 'зарядк', 'кабел', 'телефон', 'павербанк', 'пауэрбанк', 'адаптер', 'переходник', 'наушник', 'ноутбук', 'планшет', 'камер', 'батарейк', 'מטען', 'כבל', 'טלפון', 'מתאם', 'אוזני', 'מחשב', 'טאבלט', 'מצלמ', 'סוללה', 'סוללות']],
  ['toiletries', ['toothbrush*', 'toothpaste', 'floss', 'shampoo', 'conditioner', 'soap', 'shower gel', 'deodorant', 'razor*', 'comb', 'hairbrush', 'lotion', 'moisturi*', 'cream', 'sunscreen', 'spf', 'lip balm', 'makeup', 'make-up', 'perfume', 'tissues', 'cotton pads', 'hair ties', 'toiletr*', 'щетк', 'щётк', 'зубн', 'шампун', 'мыло', 'гель для душ', 'дезодор', 'бритв', 'расческ', 'расчёск', 'крем', 'солнцезащит', 'гигиен', 'косметик', 'духи', 'ватн', 'מברשת', 'משחת שיניים', 'שמפו', 'מרכך', 'סבון', 'דאודורנט', 'גילוח', 'מסרק', 'קרם', 'שפתון', 'איפור', 'בושם', 'טישו']],
  ['clothes', ['shirt*', 't-shirt*', 'tee', 'tees', 'top', 'tops', 'sweater*', 'jumper*', 'hoodie*', 'fleece', 'jacket*', 'coat*', 'pants', 'trousers', 'jeans', 'leggings', 'shorts', 'skirt*', 'dress', 'dresses', 'sock*', 'underwear', 'pajama*', 'pyjama*', 'bra', 'bras', 'hat', 'hats', 'beanie*', 'cap', 'caps', 'scarf', 'scarves', 'glove*', 'mitten*', 'boot*', 'shoe*', 'sneaker*', 'trainers', 'sandal*', 'slipper*', 'swimsuit*', 'swimwear', 'bikini*', 'thermal*', 'snowsuit*', 'belt', 'clothes', 'clothing', 'футболк', 'рубашк', 'свитер', 'кофт', 'толстовк', 'флис', 'куртк', 'пальто', 'штаны', 'брюк', 'джинс', 'леггинс', 'лосин', 'шорт', 'юбк', 'плать', 'носк', 'трус', 'белье', 'бельё', 'пижам', 'шапк', 'кепк', 'шарф', 'перчат', 'варежк', 'ботин', 'сапог', 'обув', 'кроссов', 'сандал', 'тапк', 'тапоч', 'купальник', 'плавк', 'термо', 'комбинезон', 'одежд', 'חולצ', 'סוודר', 'קפוצ\'ון', 'פליז', 'מעיל', 'ז\'קט', 'מכנס', 'ג\'ינס', 'טייץ', 'שמל', 'חצאית', 'גרב', 'תחתונ', 'פיג\'מה', 'חזיי', 'כובע', 'צעיף', 'כפפות', 'מגפ', 'נעל', 'סנדל', 'כפכפ', 'בגד ים', 'תרמי', 'בגדים']],
  ['before_trip', ['before*', 'book', 'check in', 'check-in', 'cancel*', 'pay', 'call', 'water the plants', 'water plants', 'take out', 'lock', 'unplug', 'print*', 'exchange money', 'currency', 'notify', 'pack the car', 'перед', 'до поездки', 'забронир', 'регистрац', 'оплат', 'позвон', 'полить', 'выключ', 'распечат', 'обменя', 'валют', 'לפני', 'להזמין', 'צ\'ק אין', 'לשלם', 'להתקשר', 'להשקות', 'לכבות', 'להדפיס', 'להחליף', 'מט"ח']],
  ['shopping', ['shopping', 'groceries', 'snack*', 'food', 'water', 'покупк', 'продукт', 'перекус', 'еда', 'вода', 'קניות', 'חטיפ', 'אוכל', 'מים']],
];

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const MATCHERS: [Category, ((t: string) => boolean)[]][] = DICT.map(([cat, words]) => [
  cat,
  words.map((w) => {
    if (/^[\x20-\x7e]+$/.test(w)) {
      const prefix = w.endsWith('*');
      const core = esc(prefix ? w.slice(0, -1) : w);
      const re = new RegExp(`(^|[^a-z])${core}${prefix ? '' : '(s|es)?(?![a-z])'}`, 'i');
      return (t: string) => re.test(t);
    }
    return (t: string) => t.includes(w);
  }),
]);

/** Best category for an item name, or null when nothing matched. */
export function guessCategory(text: string): Category | null {
  const t = text.toLowerCase();
  for (const [cat, tests] of MATCHERS) if (tests.some((f) => f(t))) return cat;
  return null;
}

const BUY_HEADING = /(^|[^a-z])(to buy|buy|shopping|shop)([^a-z]|$)|купить|покуп|магазин|לקנות|קניות/i;
const DONE_HEADING = /(^|[^a-z])(packed|done)([^a-z]|$)|упаковано|собрано|готово|ארוז|ארזנו/i;
const PACKED_MARK = /[✅☑✔✓]|\((packed|done|упаковано|собрано|ארוז)\)/i;
const BOUGHT_MARK = /\((bought|куплено|קנינו|נקנה)\)|(^|\s)(bought|куплено|קנינו)$/i;
const NEED_MARK = /\((buy|to buy|need to buy|купить|לקנות)\)|🛒/i;

const WHATSAPP = /^\[?\d{1,4}[./-]\d{1,2}[./-]\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[AaPp]\.?[Mm]\.?)?\]?\s*(?:[-–]\s*)?[^:]{1,40}:\s*/;
const BULLET = /^(?:[-*+•·–—▪◦○●▫■□]|\d{1,3}[.)])\s+/;
const CHECKBOX = /^\[([ xX✓✔])\]\s*/;
const STRIKE = /^(~~?)(.+)\1$/;
const MULT = '[x×х*]';

function readQty(name: string): { name: string; qty: number } {
  const tries: RegExp[] = [
    new RegExp(`^(.+?)\\s*[-–]?\\s*${MULT}\\s*(\\d{1,3})$`, 'i'),
    new RegExp(`^(.+?)\\s+(\\d{1,3})\\s*${MULT}$`, 'i'),
    new RegExp(`^(\\d{1,3})\\s*${MULT}\\s+(.+)$`, 'i'),
    /^(.+?)\s*\((\d{1,3})\)$/,
    /^(.+?)\s*[-–:]?\s*(\d{1,3})\s*(?:pcs?|pieces?|pairs?|шт\.?|штук[и]?|пар[ыа]?|יח['׳]?|יחידות|זוגות)$/i,
    /^(\d{1,3})\s+(?:pcs?|pairs?|шт\.?|пар[ыа]?|זוגות)?\s*(.+)$/i,
  ];
  for (const [n, re] of tries.entries()) {
    const m = name.match(re);
    if (!m) continue;
    const leading = n === 2 || n === 5;
    const qty = Number(leading ? m[1] : m[2]);
    const rest = (leading ? m[2] : m[1])?.trim() ?? '';
    if (rest && qty >= 1 && qty <= 999 && /\p{L}/u.test(rest)) return { name: rest, qty };
  }
  return { name, qty: 1 };
}

type Ctx = { category: Category | null; shopping: ShoppingState; packed: boolean };

function headingOf(line: string): string | null {
  const md = line.match(/^#{1,6}\s+(.+)$/);
  if (md) return md[1]!;
  const bold = line.match(/^\*\*(.+?)\*\*:?$/) ?? line.match(/^\*([^*]+)\*:?$/);
  if (bold) return bold[1]!;
  if (/^[^-*•\d[].{0,40}:$/.test(line)) return line.slice(0, -1);
  return null;
}

function headingCtx(h: string): Ctx {
  const clean = h.replace(/[^\p{L}\p{N}\s'"-]/gu, ' ').trim();
  if (DONE_HEADING.test(clean)) return { category: null, shopping: 'none', packed: true };
  if (BUY_HEADING.test(clean)) return { category: null, shopping: 'need', packed: false };
  return { category: guessCategory(clean) ?? null, shopping: 'none', packed: false };
}

let seq = 0;
const nextKey = () => `r${Date.now().toString(36)}${(seq++).toString(36)}`;

function parseLine(raw: string, ctx: Ctx): ParsedRow[] {
  let line = raw.replace(WHATSAPP, '').trim();
  if (!line || /^https?:\/\//i.test(line) || line.length > 160) return [];
  let packed = ctx.packed;
  let shopping = ctx.shopping;
  const bulleted = BULLET.test(line);
  line = line.replace(BULLET, '');
  const box = line.match(CHECKBOX);
  if (box) {
    packed = box[1] !== ' ';
    line = line.replace(CHECKBOX, '');
  }
  const strike = line.match(STRIKE);
  if (strike) {
    packed = true;
    line = strike[2]!;
  }
  if (PACKED_MARK.test(line)) packed = true;
  // Ticked off under a "to buy" heading means it's already sorted, not still to buy.
  if ((box || strike || PACKED_MARK.test(line)) && packed && ctx.shopping === 'need') shopping = 'bought';
  if (BOUGHT_MARK.test(line)) shopping = 'bought';
  else if (NEED_MARK.test(line)) shopping = 'need';
  const verb = line.match(/^(?:buy|to buy|купить|докупить|לקנות)\s+(.+)$/i);
  if (verb) {
    shopping = 'need';
    line = verb[1]!;
  }
  line = line
    .replace(PACKED_MARK, '')
    .replace(BOUGHT_MARK, '')
    .replace(NEED_MARK, '')
    .replace(/[❌⬜☐◻️🔲]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

  // "toothbrush, toothpaste, floss" in a chat becomes three items.
  const parts = !bulleted && line.includes(',') ? line.split(/\s*,\s*/).filter(Boolean) : [line];
  const split = parts.length > 1 && parts.every((p) => p.length <= 32) ? parts : [line];

  return split.flatMap((piece) => {
    let notes = '';
    const noted = piece.match(/^(.+?)\s+(?:—|\||\/\/)\s+(.+)$/);
    if (noted) {
      piece = noted[1]!;
      notes = noted[2]!;
    }
    const { name, qty } = readQty(piece.replace(/[:;.]+$/, '').trim());
    if (!/\p{L}/u.test(name)) return [];
    const category = ctx.category ?? guessCategory(name) ?? (shopping === 'need' ? 'shopping' : 'other');
    return [{ key: nextKey(), name: name.slice(0, 80), qty, category, packed, shopping, notes: notes.slice(0, 300) }];
  });
}

// ---------- CSV ----------

function splitCsv(text: string, delim: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const COLS: Record<string, RegExp> = {
  name: /^(name|item|items|what|thing|предмет|вещь|вещи|название|что|פריט|שם|מה)$/i,
  category: /^(category|type|group|категория|группа|раздел|קטגוריה|סוג)$/i,
  qty: /^(qty|quantity|count|amount|#|кол-?во|количество|сколько|כמות)$/i,
  status: /^(status|state|статус|סטטוס|מצב)$/i,
  packed: /^(packed|done|упаковано|собрано|ארוז)$/i,
  shopping: /^(shopping|buy|to buy|bought|покупка|купить|куплено|קנייה|לקנות)$/i,
  person: /^(person|who|for|owner|traveler|traveller|кто|для|чьё|чье|מי|עבור|בשביל)$/i,
  notes: /^(notes?|comment|comments|заметк[аи]|примечани[ея]|комментари[йи]|הערות?)$/i,
};

const YES = /^(yes|y|true|1|x|✓|✔|✅|да|есть|כן|packed|done|упаковано|ארוז)$/i;

function categoryFromCell(v: string): Category | null {
  const t = v.trim().toLowerCase();
  if (!t) return null;
  const direct: Record<string, Category> = {
    clothes: 'clothes', toiletries: 'toiletries', medicine: 'medicine', documents: 'documents', baby: 'baby',
    'baby essentials': 'baby', electronics: 'electronics', shopping: 'shopping', 'before the trip': 'before_trip', before_trip: 'before_trip', other: 'other',
  };
  return direct[t] ?? guessCategory(t);
}

function looksLikeCsv(text: string, fileName?: string) {
  const first = text.split('\n').find((l) => l.trim()) ?? '';
  const delim = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ';' : first.includes('\t') ? '\t' : ',';
  const header = first.split(delim).map((c) => c.replace(/^"|"$/g, '').trim());
  const named = header.some((h) => COLS.name!.test(h));
  return { csv: (fileName?.toLowerCase().endsWith('.csv') || named) && header.length >= 2, delim, named };
}

function parseCsv(text: string, delim: string, named: boolean): ParsedRow[] {
  const rows = splitCsv(text, delim);
  if (!rows.length) return [];
  const header = rows[0]!.map((h) => h.trim());
  const col = (k: string) => (named ? header.findIndex((h) => COLS[k]!.test(h)) : -1);
  const idx = { name: named ? col('name') : 0, category: col('category'), qty: col('qty'), status: col('status'), packed: col('packed'), shopping: col('shopping'), person: col('person'), notes: col('notes') };
  const body = named ? rows.slice(1) : rows;
  return body.flatMap((r) => {
    const get = (i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');
    const name = get(idx.name);
    if (!name || !/\p{L}/u.test(name)) return [];
    const status = get(idx.status).toLowerCase();
    const shopCell = get(idx.shopping).toLowerCase();
    let shopping: ShoppingState = 'none';
    if (/bought|purchased|куплен|נקנה|קנינו/.test(status + ' ' + shopCell)) shopping = 'bought';
    else if (/need|buy|купить|לקנות/.test(status) || YES.test(shopCell) || /need|buy|купить|לקנות/.test(shopCell)) shopping = 'need';
    const packed = YES.test(get(idx.packed)) || /^(packed|done|упаковано|собрано|ארוז)$/.test(status);
    const qty = Math.max(1, Math.min(999, parseInt(get(idx.qty), 10) || 1));
    const category = categoryFromCell(get(idx.category)) ?? guessCategory(name) ?? 'other';
    return [{ key: nextKey(), name: name.slice(0, 80), qty, category, packed, shopping, notes: get(idx.notes).slice(0, 300), person: get(idx.person) || undefined }];
  });
}

/** Reads TXT, Markdown, CSV or pasted chat/notes text into rows for the preview. */
export function parseList(text: string, fileName?: string): ParsedRow[] {
  const clean = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').replace(/[‎‏‪-‮]/g, '');
  const csv = looksLikeCsv(clean, fileName);
  if (csv.csv) return parseCsv(clean, csv.delim, csv.named);

  const out: ParsedRow[] = [];
  let ctx: Ctx = { category: null, shopping: 'none', packed: false };
  for (const raw of clean.split('\n')) {
    const line = raw.replace(WHATSAPP, '').trim();
    if (!line) continue;
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) continue;
    const h = headingOf(line);
    if (h) {
      ctx = headingCtx(h);
      continue;
    }
    out.push(...parseLine(line, ctx));
  }
  return out;
}

/** Lowercased, punctuation-free, singular-ish: "Wool Socks!" and "wool sock" compare equal. */
export function normalizeName(s: string) {
  return s
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (/^[a-z]+$/.test(w) && w.length > 3 ? w.replace(/(es|s)$/, '') : w))
    .join(' ');
}

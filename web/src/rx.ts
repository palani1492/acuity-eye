/**
 * Glasses prescription: the saved shape, and a pure parser for text read off a photo of a printed slip.
 * Everything here is a guess the person reviews. Nothing leaves the phone.
 */

export interface RxEye {
  sph: number | null;
  cyl: number | null;
  axis: number | null;
  add: number | null;
}
export interface Rx {
  right: RxEye;
  left: RxEye;
  /** Pupil distance in mm. */
  pd: number | null;
  /** Date on the slip, yyyy-mm-dd. */
  date: string | null;
  /** When it was saved on this phone. */
  at: string;
}

export interface Field<T = number> {
  value: T;
  /** 0 to 1: how sure the parser is. Below 0.7 the form should ask the person to look twice. */
  confidence: number;
}
export interface ParsedEye {
  sph: Field | null;
  cyl: Field | null;
  axis: Field | null;
  add: Field | null;
}
export interface ParsedRx {
  right: ParsedEye;
  left: ParsedEye;
  pd: Field | null;
  date: Field<string> | null;
}

const emptyEye = (): ParsedEye => ({ sph: null, cyl: null, axis: null, add: null });
export const emptyRxEye = (): RxEye => ({ sph: null, cyl: null, axis: null, add: null });

// ---------- helpers ----------

const NUM = String.raw`[+-]?\d{1,2}(?:[.,]\d{1,2})?`;
const PLANO = String.raw`PLANO|PLN|PL|NIL|BAL`;

function normalise(text: string): string {
  return text
    .replace(/[−‒–—―﹣－]/g, '-') // unicode minus and dashes
    .replace(/[×✕]/g, 'x')
    .replace(/[°]/g, ' ')
    .replace(/\r/g, '')
    .replace(/[|;]/g, ' ')
    .replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2')
    .replace(/(?<![\d.])([+-])[ \t]+(?=\d+\.\d)/g, '$1')
    .toUpperCase();
}

/** Round to the nearest 0.25 step. Returns the step and whether rounding moved it. */
function snap(v: number): { v: number; moved: boolean } {
  const s = Math.round(v * 4) / 4;
  return { v: s, moved: Math.abs(s - v) > 1e-6 };
}

function dioptre(raw: string | null, lo: number, hi: number, base: number): Field | null {
  if (raw === null) return null;
  if (new RegExp(`^(?:${PLANO})$`).test(raw)) return { value: 0, confidence: 0.9 };
  const n = Number(raw.replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  const { v, moved } = snap(n);
  if (v < lo || v > hi) return null;
  let c = base;
  if (moved) c -= 0.4;
  if (v !== 0 && !/^[+-]/.test(raw)) c -= 0.15; // a lost sign is the commonest OCR slip
  return { value: v, confidence: Math.max(0.1, +c.toFixed(2)) };
}

function axisField(raw: string | null, base: number): Field | null {
  if (raw === null) return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 180) return null;
  return { value: n, confidence: base };
}

// ---------- dates and PD ----------

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function iso(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return dt.toISOString().slice(0, 10);
}

interface Found<T> {
  field: Field<T>;
  start: number;
  end: number;
}

function findDates(s: string): Found<string>[] {
  const out: Found<string>[] = [];
  const push = (m: RegExpMatchArray, v: string | null, base: number) => {
    if (!v || m.index === undefined) return;
    const before = s.slice(Math.max(0, m.index - 14), m.index);
    const labelled = /(?:DATE|DT|DATED|ON)\s*[:.\-]?\s*$/.test(before);
    out.push({ field: { value: v, confidence: labelled ? Math.min(0.95, base + 0.1) : base }, start: m.index, end: m.index + m[0].length });
  };
  for (const m of s.matchAll(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) push(m, iso(+m[1], +m[2], +m[3]), 0.85);
  for (const m of s.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/g)) {
    // Indian slips write day first; month first only when day-first is impossible.
    const a = +m[1];
    const b = +m[2];
    const v = b > 12 ? iso(+m[3], a, b) : iso(+m[3], b, a);
    push(m, v, a <= 12 && b <= 12 ? 0.7 : 0.85);
  }
  for (const m of s.matchAll(/\b(\d{1,2})(?:ST|ND|RD|TH)?[ \-.]+(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*[ \-.,]+(\d{4}|\d{2})\b/g)) {
    push(m, iso(+m[3], MONTHS.indexOf(m[2]) + 1, +m[1]), 0.85);
  }
  for (const m of s.matchAll(/\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*[ \-.]+(\d{1,2})(?:ST|ND|RD|TH)?,?[ \-.]+(\d{4})\b/g)) {
    push(m, iso(+m[3], MONTHS.indexOf(m[1]) + 1, +m[2]), 0.85);
  }
  return out.sort((a, b) => b.field.confidence - a.field.confidence);
}

function findPd(s: string): Found<number> | null {
  const m = s.match(/\b(?:IPD|P\.?\s?D\.?|PUPIL(?:LARY)?\s*DIST(?:ANCE)?)\s*(?:\(\s*MM\s*\))?\s*[:=\-]?\s*(\d{2}(?:\.\d)?)(?:\s*[/\\]\s*(\d{2}(?:\.\d)?))?/);
  if (!m || m.index === undefined) return null;
  let v = Number(m[1]);
  if (m[2]) {
    const b = Number(m[2]);
    // 31/31 are the two eyes added together; 62/60 or 62/58 is a total plus a near value, so keep the first.
    if (v <= 40 && b <= 40) v += b;
  }
  if (v < 40 || v > 80) return null;
  return { field: { value: v, confidence: m[2] ? 0.75 : 0.85 }, start: m.index, end: m.index + m[0].length };
}

const blank = (s: string, from: number, to: number) => s.slice(0, from) + ' '.repeat(to - from) + s.slice(to);

// ---------- eye segments ----------

const EYE_LABEL = /(?:^|(?<=[\s:(]))(RIGHT(?:\s*EYE)?|R\.?\s?E\.?|R\/E|OD|O\.D\.?|LEFT(?:\s*EYE)?|L\.?\s?E\.?|L\/E|OS|O\.S\.?|OU)(?=[\s:).\-+\d]|$)|^[ \t]*(R|L)(?=[ \t:.\-+\d]|$)/gm;

interface Seg {
  eye: 'right' | 'left';
  text: string;
}

function segments(s: string): { segs: Seg[]; head: string } {
  const marks: { eye: 'right' | 'left' | null; start: number; end: number }[] = [];
  for (const m of s.matchAll(EYE_LABEL)) {
    const w = (m[1] ?? m[2]).replace(/[\s.]/g, '');
    const eye = /^(R|RIGHT|RE|OD|R\/E)/.test(w) && !/^OU/.test(w) ? 'right' : /^OU/.test(w) ? null : 'left';
    const idx = m.index ?? 0;
    const start = m[0].startsWith(' ') || m[0].startsWith('\t') ? idx + m[0].search(/\S/) : idx;
    marks.push({ eye, start, end: idx + m[0].length });
  }
  const segs: Seg[] = [];
  const first = marks[0];
  const head = first ? s.slice(0, first.start) : s;
  for (let i = 0; i < marks.length; i++) {
    const cur = marks[i];
    if (!cur.eye) continue;
    // Merge labels naming the same eye in a row: "Right Eye (OD)".
    let end = marks[i + 1] ? marks[i + 1].start : s.length;
    let from = cur.end;
    let j = i + 1;
    while (marks[j] && marks[j].eye === cur.eye && /^[\s:()\-]*$/.test(s.slice(from, marks[j].start))) {
      from = marks[j].end;
      end = marks[j + 1] ? marks[j + 1].start : s.length;
      j++;
    }
    i = j - 1;
    segs.push({ eye: cur.eye, text: s.slice(from, end) });
  }
  return { segs, head };
}

const LABELS = String.raw`SPHERICAL|SPHERE|SPH|SP|DS|CYLINDER|CYLINDRICAL|CYL|DC|AXIS|AX|ADDITION|ADD|NEAR|NV|PRISM|BASE|VA|V\/A|DV|DIST(?:ANCE)?`;
const VAL = String.raw`(${PLANO}|${NUM})(?![\d.])`;

function labelled(text: string, names: string): string | null {
  const m = text.match(new RegExp(`\\b(?:${names})\\b[ \\t]*[:=]?[ \\t]*(?:\\(\\s*[A-Z]+\\s*\\)[ \\t]*)?${VAL}`));
  return m ? m[1] : null;
}

function parseSegment(text: string, hasAddColumn: boolean, hasCylColumn: boolean): { eye: ParsedEye; globalAdd: Field | null } {
  const eye = emptyEye();
  let globalAdd: Field | null = null;
  const lines = text.split('\n');
  const rowLine = lines[0] ?? '';
  const rest = lines.slice(1).join('\n');

  // Attached "+2.00 ADD" becomes "ADD +2.00".
  const fix = (l: string) => l.replace(/(\+?\d+\.\d{2})[ \t]*(?:ADD|ADDITION)\b(?![ \t]*[:=]?[ \t]*[+-]?\d)/g, 'ADD $1');
  const body = lines.map(fix).join('\n');
  const flat = body.replace(/\n/g, ' ');

  const sph = labelled(flat, 'SPHERICAL|SPHERE|SPH|DS');
  const cyl = labelled(flat, 'CYLINDER|CYLINDRICAL|CYL|DC');
  const axLab = flat.match(/\b(?:AXIS|AX)\b[ \t]*[:=]?[ \t]*(\d{1,3})(?![\d.])/);
  const add = labelled(flat, 'ADDITION|ADD|NEAR ADD|NV ADD');
  const anyLabel = sph !== null || cyl !== null || axLab !== null;

  if (anyLabel) {
    eye.sph = dioptre(sph, -20, 20, 0.9);
    eye.cyl = dioptre(cyl, -10, 10, 0.9);
    eye.axis = axisField(axLab?.[1] ?? null, 0.9);
    eye.add = dioptre(add, 0, 4, 0.85);
    // "x 180" after the cylinder, with no AXIS word.
    if (!eye.axis) {
      const x = flat.match(/\bX[ \t]*(\d{1,3})(?![\d.])/);
      if (x) eye.axis = axisField(x[1], 0.8);
    }
    return { eye, globalAdd };
  }

  // Positional: a table row, or "-1.25 / -0.50 x 180".
  let row = fix(rowLine).replace(/\b[56]\/\d{1,2}\b/g, ' ');
  let axisRaw: string | null = null;
  const x = row.match(/\bX[ \t]*(\d{1,3})(?![\d.])/);
  if (x) {
    axisRaw = x[1];
    row = row.replace(x[0], ' ');
  }
  const rowAdd = labelled(row, 'ADDITION|ADD');
  if (rowAdd !== null) row = row.replace(/\b(?:ADDITION|ADD)\b[ \t]*[:=]?[ \t]*[+-]?\d+(?:\.\d+)?/, ' ');
  row = row.replace(new RegExp(`\\b(?:${LABELS})\\b`, 'g'), ' ');
  const toks = [...row.matchAll(new RegExp(`(?<![\\w.])(${PLANO}|[+-]?\\d{1,3}(?:\\.\\d{1,2})?)(?![\\w.])`, 'g'))].map((m) => m[1]);
  const decimals: string[] = [];
  for (const t of toks) {
    const isPlano = new RegExp(`^(?:${PLANO})$`).test(t);
    if (!isPlano && /^\d{1,3}$/.test(t) && axisRaw === null && Number(t) <= 180) axisRaw = t;
    else if (isPlano || /\./.test(t) || /^[+-]/.test(t)) decimals.push(t);
  }
  const [d1, d2, d3] = decimals;
  eye.sph = dioptre(d1 ?? null, -20, 20, 0.8);
  if (d3 !== undefined) {
    eye.cyl = dioptre(d2, -10, 10, 0.8);
    eye.add = dioptre(d3, 0, 4, 0.75);
  } else if (d2 !== undefined) {
    const second = dioptre(d2, -10, 10, 0.8);
    const asAdd = hasAddColumn && !hasCylColumn && axisRaw === null;
    if (asAdd) eye.add = dioptre(d2, 0, 4, 0.7);
    else eye.cyl = second;
  }
  if (rowAdd !== null) eye.add = dioptre(rowAdd, 0, 4, 0.85);
  // An axis only means something next to a cylinder.
  if (eye.cyl && eye.cyl.value !== 0) eye.axis = axisField(axisRaw, 0.8);
  else if (axisRaw !== null && !eye.cyl) eye.axis = null;

  // A separate "ADD +2.00" line after a table row applies to both eyes.
  const g = labelled(fix(rest).replace(/\n/g, ' '), 'ADDITION|ADD|NEAR ADD|NV ADD|NEAR');
  if (g !== null) globalAdd = dioptre(g, 0, 4, 0.6);
  return { eye, globalAdd };
}

/** Read a prescription out of OCR text. Fields it cannot find are null, never guessed. */
export function parseRx(text: string): ParsedRx {
  let s = normalise(text);
  const out: ParsedRx = { right: emptyEye(), left: emptyEye(), pd: null, date: null };

  const pd = findPd(s);
  if (pd) {
    out.pd = pd.field;
    s = blank(s, pd.start, pd.end);
  }
  const dates = findDates(s);
  if (dates.length) {
    out.date = dates[0].field;
    for (const d of dates.sort((a, b) => b.start - a.start)) s = blank(s, d.start, d.end);
  }

  const { segs, head } = segments(s);
  const headerLine = [...head.split('\n'), ...s.split('\n')].find((l) => (l.match(/\b(?:SPH|CYL|AXIS|ADD)\b/g) ?? []).length >= 2) ?? '';
  const hasAddColumn = /\bADD\b/.test(headerLine);
  const hasCylColumn = /\bCYL|\bDC\b/.test(headerLine);
  let globalAdd: Field | null = null;
  for (const seg of segs) {
    if (out[seg.eye].sph || out[seg.eye].cyl) continue; // first block for an eye wins
    const r = parseSegment(seg.text, hasAddColumn, hasCylColumn);
    out[seg.eye] = r.eye;
    globalAdd = globalAdd ?? r.globalAdd;
  }
  // A lone "ADD +2.00" line outside the rows, e.g. under the table or in the header.
  if (!globalAdd) {
    const g = labelled(s.replace(/\n/g, ' ').replace(/(\+?\d+\.\d{2})[ \t]*ADD\b/g, 'ADD $1'), 'NEAR ADD|NV ADD|ADDITION|ADD');
    const eyeAdds = [out.right.add, out.left.add].some(Boolean);
    if (g !== null && !eyeAdds) globalAdd = dioptre(g, 0, 4, 0.6);
  }
  if (globalAdd) for (const e of ['right', 'left'] as const) if (!out[e].add) out[e].add = globalAdd;
  return out;
}

/** Plain Rx from parsed fields. Used to prefill the review form. */
export function toRx(p: ParsedRx, at = new Date().toISOString()): Rx {
  const eye = (e: ParsedEye): RxEye => ({ sph: e.sph?.value ?? null, cyl: e.cyl?.value ?? null, axis: e.axis?.value ?? null, add: e.add?.value ?? null });
  return { right: eye(p.right), left: eye(p.left), pd: p.pd?.value ?? null, date: p.date?.value ?? null, at };
}

// ---------- display and hint ----------

export const fmtDioptre = (v: number) => (v > 0 ? '+' : v < 0 ? '-' : '') + Math.abs(v).toFixed(2);

/** "-1.25 / -0.50 x 180", "-1.25" when there is no cylinder, "plano" for 0. */
export function fmtRxEye(e: RxEye): string {
  if (e.sph === null && e.cyl === null) return '—';
  const sph = e.sph === null ? '—' : e.sph === 0 && !e.cyl ? 'plano' : fmtDioptre(e.sph);
  const cyl = e.cyl ? ` / ${fmtDioptre(e.cyl)}${e.axis !== null ? ` x ${e.axis}` : ''}` : '';
  const add = e.add ? ` add ${fmtDioptre(e.add)}` : '';
  return `${sph}${cyl}${add}`;
}

export function rxIsEmpty(rx: Rx): boolean {
  const empty = (e: RxEye) => e.sph === null && e.cyl === null && e.axis === null && e.add === null;
  return empty(rx.right) && empty(rx.left);
}

/** True when the slip's own date is more than a year before `now`. No date: false. */
export function rxOlderThanYear(rx: Rx, now: Date = new Date()): boolean {
  if (!rx.date) return false;
  const d = new Date(`${rx.date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return false;
  const limit = new Date(Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), now.getUTCDate()));
  return d.getTime() < limit.getTime();
}

/** Picker values: 0.25 steps from lo to hi. */
export function steps(lo: number, hi: number, step = 0.25): number[] {
  const n = Math.round((hi - lo) / step);
  return Array.from({ length: n + 1 }, (_, i) => +(lo + i * step).toFixed(2));
}

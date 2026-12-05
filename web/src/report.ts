/**
 * Family report helpers. A shared result travels inside the link's #fragment, which browsers never send to a
 * server, so no server ever stores anyone's eye result. Calendar reminders carry no health detail.
 */
import { lineIndex } from './optics';
import type { Person } from './store';
import type { Light } from './verdict';

/** Per-eye flags kept out of the eye objects in a link: borderline = "bl", limited = "lm". Old links have neither. */
const FLAGS = [
  ['borderline', 'bl'],
  ['limited', 'lm'],
] as const;

const KEYS = ['name', 'age', 'at', 'distanceMm', 'right', 'left', 'near', 'flags', 'colour', 'amsler', 'dial', 'duo', 'chart'] as const;

function b64urlEncode(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(s: string): string {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** Compact, versioned code for one person's result (no local id). */
export function encodeResult(p: Person): string {
  const o: Record<string, unknown> = { v: 1 };
  for (const k of KEYS) if (p[k] !== undefined) o[k] = p[k];
  // Eye flags travel as two short top-level keys ("r", "l", "rl") instead of a field inside each eye.
  for (const [flag, short] of FLAGS) {
    const eyes = (['right', 'left'] as const).filter((k) => p[k]?.[flag]);
    if (eyes.length) o[short] = eyes.map((k) => k[0]).join('');
    for (const k of eyes) o[k] = { ...(o[k] as object), [flag]: undefined };
  }
  return b64urlEncode(JSON.stringify(o));
}

/** Decode a shared code. Anything malformed gives null, never a half-filled result. */
export function decodeResult(code: string): Person | null {
  try {
    const o = JSON.parse(b64urlDecode(code)) as Record<string, unknown>;
    if (o.v !== 1 || typeof o.name !== 'string' || typeof o.distanceMm !== 'number') return null;
    if (o.age !== null && o.age !== undefined && typeof o.age !== 'number') return null;
    // A link is unsigned: anyone can type one. Accept only values the chart can produce (see LINES; 1.3 = worse than 6/60).
    const scoreOk = (e: unknown): boolean => {
      if (typeof e !== 'object' || e === null) return false;
      const { line, logmar, trials } = e as { line?: unknown; logmar?: unknown; trials?: unknown };
      if (typeof logmar !== 'number' || !Number.isFinite(logmar) || logmar < -0.3 || logmar > 1.3) return false;
      if (line !== null && !(typeof line === 'string' && lineIndex(line) >= 0)) return false;
      return trials === undefined || (typeof trials === 'number' && Number.isFinite(trials) && trials >= 0 && trials <= 200);
    };
    const eyeOk = (e: unknown) => e === undefined || (scoreOk(e) && ((e as { pinhole?: unknown }).pinhole === undefined || scoreOk((e as { pinhole?: unknown }).pinhole)));
    if (!eyeOk(o.right) || !eyeOk(o.left)) return null;
    const p = { id: 'shared', age: null, at: '', ...Object.fromEntries(KEYS.filter((k) => o[k] !== undefined).map((k) => [k, o[k]])) } as Person;
    p.name = p.name.slice(0, 60);
    // Flags come only from the two short keys; any flag typed inside an eye object is dropped.
    for (const k of ['right', 'left'] as const) {
      const e = p[k];
      if (!e) continue;
      const { borderline: _b, limited: _l, ...plain } = e;
      p[k] = { ...plain, ...Object.fromEntries(FLAGS.filter(([, short]) => typeof o[short] === 'string' && (o[short] as string).includes(k[0])).map(([flag]) => [flag, true])) };
    }
    if (p.chart !== 'letters' && p.chart !== 'pictures') delete p.chart;
    return p;
  } catch {
    return null;
  }
}

/** WhatsApp share without a phone number: the person picks the chat. */
export function waLink(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/**
 * Days until the follow-up. Urgent symptoms: today. Red: a week (matches "Go within a week"). Amber: a month (matches "get an eye test within a month"; books the
 * glasses test). Green: a year (WHO/AAO yearly re-check for children and diabetics; adults also fine at a year).
 */
export function followUpDays(light: Light, isUrgent: boolean): number {
  if (isUrgent) return 0;
  if (light === 'red') return 7;
  if (light === 'amber') return 30;
  return 365;
}

export function addDays(from: Date, days: number): Date {
  const d = new Date(from.getTime());
  d.setDate(d.getDate() + days);
  return d;
}

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
/** RFC 5545 text escaping. */
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** All-day calendar reminder. Title and note are plain text the caller chooses; keep health detail out. */
export function icsEvent(o: { uid: string; date: Date; title: string; note: string; now?: Date }): string {
  const now = o.now ?? new Date();
  const stamp = `${ymd(now)}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}00Z`;
  const end = addDays(o.date, 1);
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//eye-check//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${o.uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${ymd(o.date)}`,
    `DTEND;VALUE=DATE:${ymd(end)}`,
    `SUMMARY:${esc(o.title)}`,
    `DESCRIPTION:${esc(o.note)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(o.title)}`,
    'TRIGGER:-PT15H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

/** One CSV row per child for the screener summary. Quotes every field (names may hold commas). */
export function toCsv(rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => {
    const s = v === null ? '' : String(v);
    // Spreadsheet formula injection guard: a leading = + - @ is made literal.
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

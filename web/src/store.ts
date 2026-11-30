import { STORE_PREFIX } from './brand';
import type { Lang } from './langs';
import type { Rx } from './rx';
import type { ChartType, PreviewChart } from './optotypes';

export interface Calibration {
  pxPerMm: number;
  /** devicePixelRatio when calibrated: a change means browser zoom changed, so the size must be set again. */
  dpr: number;
  at: string;
}

export interface EyeScore {
  /** Finest line passed, null = worse than 6/60. */
  line: string | null;
  logmar: number;
  trials: number;
  /** Too close to call (borderline.ts): never shown as a pass; the family is offered a re-check of this eye. */
  borderline?: true;
  /** The line is the finest this screen can draw (screenfit.ts): read it as "6/9 or better". */
  limited?: true;
}

export interface EyeResult extends EyeScore {
  pinhole?: EyeScore;
}

export interface Person {
  id: string;
  name: string;
  age: number | null;
  at: string;
  distanceMm: number;
  right?: EyeResult;
  left?: EyeResult;
  /** Reading check at 40 cm, both eyes. n = finest N size read, null = not even N24. */
  near?: { n: number | null; trials: number };
  /** Red-flag answers. */
  flags?: Partial<Record<FlagKey, boolean>>;
  colour?: 'normal' | 'possible-rg' | 'unreliable';
  /** true = lines wavy/missing (Amsler) or some lines darker (dial). */
  amsler?: { right?: boolean; left?: boolean };
  dial?: { right?: boolean; left?: boolean };
  /** Red-green check, which half looked sharper, per eye. A hint only; never part of the verdict. */
  duo?: { right?: 'red' | 'green' | 'same'; left?: 'red' | 'green' | 'same' };
  /** Faint-letters check (preview): log contrast sensitivity, null = no step passed. A hint only; phone only (not in the share link). */
  contrast?: { logCS: number | null; trials: number };
  /** Near-point finder (preview): distance where small print first blurred, cm. A hint only; phone only (not in the share link). */
  nearPoint?: { cm: number; how: 'camera' | 'ruler' };
  /** Glasses prescription, typed or read from a photo (preview). Phone only: never in the share link (see KEYS in report.ts). */
  rx?: Rx;
  /** Answer on the glasses card: were the saved glasses worn for this check? Unset = not asked yet. */
  rxWorn?: boolean;
  /** Preview chart used (letters or pictures). Absent = the tumbling E. */
  chart?: PreviewChart;
  /** Past checks of this person on this phone, oldest first, capped (see history.ts). Never in the share link. */
  history?: CheckEntry[];
  /** "Did they see an eye doctor?" answer for the latest check. Never in the share link. */
  followUp?: FollowUp;
}

/** One past check, kept small. verdict is the traffic-light string at the time (kept generic so new states slot in). */
export interface CheckEntry {
  at: string;
  distanceMm: number;
  right?: { line: string | null; logmar: number; pinhole?: { line: string | null; logmar: number } };
  left?: { line: string | null; logmar: number; pinhole?: { line: string | null; logmar: number } };
  /** Reading check: finest N size read, null = not even N24, undefined = not tested. */
  near?: number | null;
  verdict: string;
}

export interface FollowUp {
  status: 'went' | 'not-yet' | 'booked';
  at: string;
  glasses?: boolean;
}

export const URGENT_FLAGS = ['sudden', 'curtain', 'pain', 'injury'] as const;
export const FLAGS = [...URGENT_FLAGS, 'diabetes'] as const;
export type FlagKey = (typeof FLAGS)[number];

export interface Settings {
  lang: Lang;
  distanceMm: 3000 | 2000;
  /** Pass line in each eye. WHO 2023: 6/12. */
  passLine: string;
  /** Spoken answers on (tap always works). */
  voice: boolean;
  /** Experimental neural speech detector (Silero). Off by default; `?vad=silero` also turns it on. */
  vad?: boolean;
  /** Chart type. Default tumbling E; letters and pictures are previews. */
  chart: ChartType;
}

const mem = new Map<string, string>();
export function read<T>(k: string, fallback: T): T {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORE_PREFIX + k) : mem.get(k);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
/** A stored list, keeping only object entries: damaged storage ("null", "abc", [null]) reads as an empty list, never a crash. */
export function readList<T extends object>(k: string): T[] {
  const v = read<unknown>(k, []);
  return Array.isArray(v) ? (v.filter((x) => x !== null && typeof x === 'object' && !Array.isArray(x)) as T[]) : [];
}
export function write(k: string, v: unknown) {
  const raw = JSON.stringify(v);
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORE_PREFIX + k, raw);
    else mem.set(k, raw);
  } catch {
    mem.set(k, raw);
  }
}

export const DEFAULT_SETTINGS: Settings = { lang: 'en', distanceMm: 3000, passLine: '6/12', voice: true, chart: 'e' };

export function getSettings(): Settings {
  const v = read<unknown>('settings', {});
  return { ...DEFAULT_SETTINGS, ...(v && typeof v === 'object' && !Array.isArray(v) ? (v as Partial<Settings>) : {}) };
}
export function setSettings(patch: Partial<Settings>): Settings {
  const s = { ...getSettings(), ...patch };
  write('settings', s);
  return s;
}

export function getCalibration(): Calibration | null {
  return read<Calibration | null>('calibration', null);
}
export function setCalibration(c: Calibration) {
  write('calibration', c);
}
/** Saved calibration that still matches the current zoom, else null. */
/**
 * The saved card size, if it was made at this zoom and is physically possible. `shortSidePx` is the screen's shorter
 * side in CSS px: no phone screen is under 50 mm across, so a size that would make it smaller was a bad match
 * (for example the card dragged too wide) and the card step is asked again.
 */
export function validCalibration(dpr: number, shortSidePx = typeof screen === 'undefined' ? 0 : Math.min(screen.width, screen.height)): Calibration | null {
  const c = getCalibration();
  if (!c || Math.abs(c.dpr - dpr) >= 0.01 || !(c.pxPerMm >= 0.2)) return null; // under 0.2 CSS px/mm (5 ppi) is damaged data, not a screen
  if (shortSidePx > 0 && shortSidePx / c.pxPerMm < MIN_SCREEN_MM) return null;
  return c;
}
export const MIN_SCREEN_MM = 50;

/** People checked on this phone. Stays on the phone: nothing is sent to a server. */
export function getPeople(): Person[] {
  return readList<Person>('people');
}
export function savePerson(p: Person) {
  const all = getPeople().filter((x) => x.id !== p.id);
  all.push(p);
  write('people', all);
}
/** Change a saved person's name or age. Their checks, history and glasses stay. A blank name keeps the old one. */
export function updatePerson(id: string, patch: { name: string; age: number | null }): Person | null {
  const p = getPeople().find((x) => x.id === id);
  if (!p) return null;
  const name = patch.name.trim().slice(0, 40) || p.name;
  const next = { ...p, name, age: patch.age };
  write('people', getPeople().map((x) => (x.id === id ? next : x)));
  return next;
}
/** Remove a person and everything kept with them (checks, history, glasses, follow-up) from this phone. */
export function deletePerson(id: string): void {
  write('people', getPeople().filter((x) => x.id !== id));
}
export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/**
 * Front-camera focal length for the distance guide (preview), as a fraction of the frame's long side.
 * Saved by the one-tap "I'm at my measured distance" step so other family members get accurate readings.
 */
export function getCamFocalRel(): number | null {
  const v = read<number | null>('camFocalRel', null);
  return typeof v === 'number' && v > 0.2 && v < 10 ? v : null;
}
export function setCamFocalRel(rel: number) {
  write('camFocalRel', rel);
}
/** Were the saved glasses worn for the check? Decides how the glasses card compares old and new. */
export function setRxWorn(id: string, worn: boolean) {
  const p = getPeople().find((x) => x.id === id);
  if (p) savePerson({ ...p, rxWorn: worn });
}
/** Save or replace one person's glasses prescription on this phone. */
export function saveRx(id: string, rx: Rx) {
  const p = getPeople().find((x) => x.id === id);
  if (p) savePerson({ ...p, rx });
}

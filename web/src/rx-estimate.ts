/**
 * Estimated glasses card: a rough guess at the glasses power from a screening, per eye. Pure, no DOM, no copy.
 * It never replaces a refraction: CYL and AXIS are not measured, and the SPH is a range from one rough rule.
 */
import { eyePasses, nearPasses, pinholeHelps, readerPower } from './verdict';
import { rxOlderThanYear, type Rx } from './rx';
import type { EyeResult, Person } from './store';

export type Sign = 'minus' | 'plus' | 'unknown';

export type SphEstimate =
  /** Eye not tested. */
  | { kind: 'none' }
  /** Reads 6/7.5 or better uncorrected: no distance power expected. */
  | { kind: 'plano' }
  /** Magnitude in dioptres, lo to hi (hi null = "or more"). lo 0 = "plano to hi" (finest line the screen can draw). */
  | { kind: 'range'; lo: number; hi: number | null; sign: Sign }
  /** A weak eye the pinhole did not help (or that saw no E and had no pinhole): glasses may not fix it. */
  | { kind: 'doctor' };

export interface EyeEstimate {
  sph: SphEstimate;
  /** The line clock said some lines looked darker: astigmatism possible. No number, no axis: not measured. */
  cylPossible: boolean;
}

export interface RxEstimate {
  right: EyeEstimate;
  left: EyeEstimate;
  /** Reading add by age ("+2.00"), only when small print was hard. Null = not suggested. */
  add: string | null;
}

/**
 * Uncorrected distance acuity to spherical power, as a magnitude range in dioptres.
 * A rough rule of thumb for MYOPIA only (blur from short sight grows with the dioptres; long-sighted eyes can
 * focus some of it away, so for them it under-reads). Rows: 6/6-6/7.5 plano; 6/9 0.25-0.75; 6/12 0.75-1.25;
 * 6/18 1.25-1.75; 6/24 1.50-2.00; 6/36 2.00-2.75; 6/60 or worse 2.75 or more.
 * Source: [U] the conservative table given in the build brief (30 Nov 2026). I searched for a published
 * acuity-to-dioptre table and found none I could open and quote, so treat these numbers as unverified.
 * Rows are matched by the line's logMAR (upper bound of each row), so a line between rows takes the weaker row.
 */
export const SPH_TABLE: readonly { maxLogmar: number; lo: number; hi: number | null }[] = [
  { maxLogmar: 0.1, lo: 0, hi: 0 }, // 6/6 to 6/7.5
  { maxLogmar: Math.log10(9 / 6), lo: 0.25, hi: 0.75 }, // 6/9
  { maxLogmar: Math.log10(12 / 6), lo: 0.75, hi: 1.25 }, // 6/12
  { maxLogmar: Math.log10(18 / 6), lo: 1.25, hi: 1.75 }, // 6/18
  { maxLogmar: Math.log10(24 / 6), lo: 1.5, hi: 2.0 }, // 6/24
  { maxLogmar: Math.log10(36 / 6), lo: 2.0, hi: 2.75 }, // 6/36
];
const EPS = 1e-6;

function sphRange(e: EyeResult): { lo: number; hi: number | null } {
  if (e.line === null) return { lo: 2.75, hi: null };
  // Key on the Snellen line the eye row shows (stored logMAR can be rounded: 6/9 saved as 0.18); logMAR is the fallback.
  const denom = Number(/^6\/(\d+(?:\.\d+)?)$/.exec(e.line)?.[1]);
  const logmar = denom > 0 ? Math.log10(denom / 6) : e.logmar;
  const row = SPH_TABLE.find((r) => logmar <= r.maxLogmar + 0.01);
  const r = row ?? { lo: 2.75, hi: null };
  // "6/9 or better" (the screen could not draw a finer line): the lower end is plano.
  return e.limited ? { lo: 0, hi: r.hi } : { lo: r.lo, hi: r.hi };
}

/**
 * Short or long sight, from hints that never touch the verdict. Minus: the red half looked sharper (duochrome),
 * or small print read fine (N6) while this eye is weak far away. Plus: the green half looked sharper.
 * Both kinds of hint, or none: unknown.
 */
export function sphSign(p: Pick<Person, 'duo' | 'near'>, eye: 'right' | 'left'): Sign {
  const duo = p.duo?.[eye];
  const minus = duo === 'red' || (!!p.near && nearPasses(p.near.n));
  const plus = duo === 'green';
  if (minus && plus) return 'unknown';
  return minus ? 'minus' : plus ? 'plus' : 'unknown';
}

export function estimateEye(p: Pick<Person, 'duo' | 'near' | 'dial' | 'right' | 'left'>, eye: 'right' | 'left', passLine: string): EyeEstimate {
  const e = p[eye];
  const cylPossible = !!p.dial?.[eye];
  if (!e) return { sph: { kind: 'none' }, cylPossible };
  // Same rule as the red light (verdict.ts): a failing eye the pinhole did not help is not a glasses problem.
  if (!eyePasses(e, passLine) && (e.pinhole ? !pinholeHelps(e) : e.line === null)) return { sph: { kind: 'doctor' }, cylPossible };
  const r = sphRange(e);
  if (r.lo === 0 && r.hi === 0) return { sph: { kind: 'plano' }, cylPossible };
  return { sph: { kind: 'range', lo: r.lo, hi: r.hi, sign: sphSign(p, eye) }, cylPossible };
}

/** The whole card. ADD follows the result screen's reading row: only when small print was hard, and only from 40. */
export function estimateRx(p: Pick<Person, 'duo' | 'near' | 'dial' | 'right' | 'left' | 'age'>, passLine: string): RxEstimate {
  const add = p.near && !nearPasses(p.near.n) ? readerPower(p.age) : null;
  return { right: estimateEye(p, 'right', passLine), left: estimateEye(p, 'left', passLine), add };
}

export type Change = 'same' | 'stronger' | 'weaker';

export interface EyeChange {
  change: Change;
}

export interface RxComparison {
  right: EyeChange | null;
  left: EyeChange | null;
  /** The slip's own date is more than a year ago. */
  slipOld: boolean;
}

/**
 * Old slip vs today's estimate, per eye. Uses the slip's spherical equivalent (SPH + CYL/2), which is what
 * blurs the chart and does not change between plus- and minus-cylinder writing. Within the range: about the same;
 * today's range above it: stronger; below it: weaker. No line when the eye has no estimate (untested, or "see a
 * doctor"), the slip has no SPH for that eye, or the known signs disagree (a minus estimate against a plus slip).
 * For a check done WITHOUT glasses. With the glasses on, use compareWorn.
 */
export function compareEye(est: EyeEstimate, old: Rx['right']): EyeChange | null {
  if (old.sph === null) return null;
  const s = est.sph;
  if (s.kind === 'none' || s.kind === 'doctor') return null;
  const se = old.sph + (old.cyl ?? 0) / 2;
  const mag = Math.abs(se);
  if (s.kind === 'plano') return { change: mag <= 0.25 + EPS ? 'same' : 'weaker' };
  if ((s.sign === 'minus' && se > EPS) || (s.sign === 'plus' && se < -EPS)) return null;
  if (mag < s.lo - EPS) return { change: 'stronger' };
  if (s.hi !== null && mag > s.hi + EPS) return { change: 'weaker' };
  return { change: 'same' };
}

export function compareRx(est: RxEstimate, rx: Rx, now: Date = new Date()): RxComparison {
  return { right: compareEye(est.right, rx.right), left: compareEye(est.left, rx.left), slipOld: rxOlderThanYear(rx, now) };
}

/** "-0.25 to -0.75" style ("–" between), "±1.25 – ±1.75" when the sign is unknown; `more` words "2.75 or more". */
export function fmtSphRange(s: Extract<SphEstimate, { kind: 'range' }>, more: (v: string) => string = (v) => `${v}+`): string {
  const pre = s.sign === 'minus' ? '-' : s.sign === 'plus' ? '+' : '±';
  const n = (v: number) => `${pre}${v.toFixed(2)}`;
  if (s.hi === null) return more(n(s.lo));
  return `${s.lo === 0 ? '0.00' : n(s.lo)} – ${n(s.hi)}`;
}

/**
 * The check was done WITH the saved glasses on: the result is what is left over on top of them. A passing eye means
 * the glasses still do their job; a weak eye the pinhole helped means they may need to be stronger by about the
 * estimate's range. No line for an untested eye or a "see a doctor" eye (the card already says that).
 */
export type WornChange = { change: 'works' } | { change: 'stronger'; by: Extract<SphEstimate, { kind: 'range' }> };
export function compareWorn(est: EyeEstimate): WornChange | null {
  const s = est.sph;
  if (s.kind === 'plano') return { change: 'works' };
  if (s.kind === 'range') return { change: 'stronger', by: s };
  return null;
}

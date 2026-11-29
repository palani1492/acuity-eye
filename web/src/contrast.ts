/**
 * "Faint letters" check (preview, optional): a Pelli-Robson-style contrast sensitivity hint.
 *
 * Both eyes open, tumbling E's of one large fixed size at about 1 m, fading in 0.15 log steps. Same answer path as
 * the eye test (voice, taps, keys), so it works in every language. A HINT only: it never changes the traffic light.
 *
 * Source: Pelli, Robson & Wilkins (1988), Clin Vis Sci 2:187-199 (the chart: 0.15 log steps, 3 letters per step,
 * 1 m). Clinical practice treats about 1.65 log CS or better as normal for adults under 60, with lower values
 * acceptable in older age (age trend: Mantyjarvi & Laitinen 2001, J Cataract Refract Surg 27(2):261-266, doi:10.1016/s0886-3350(00)00562-9, normal values for the
 * Pelli-Robson test). The age cut-offs below are a conservative reading of those norms, not copied from a table.
 *
 * SCREEN LIMITS. A phone is not a calibrated display: its gamma, brightness setting, glare and 8-bit steps all bend
 * the true contrast. Near white, 1% contrast is one code value, so the faintest steps are coarse. The greys are
 * drawn from the exact sRGB transfer function (`greyFor`), and the cut-offs are set 0.15 log lower than the printed
 * chart norms to allow for this. Treat the result as a nudge to get an eye check, nothing more.
 */
import { DIRS, type Answer, type Dir, type Done, type Trial } from './staircase';

/** Chart step in log units (Pelli-Robson). */
export const STEP_LOG = 0.15;
/** Steps from log CS 0.00 (100%) to 2.10 (0.8%), 15 in all. */
export const STEP_COUNT = 15;
/** log CS of step i, rounded to two decimals so labels and comparisons are exact. */
export const stepLogCS = (i: number) => Math.round(i * STEP_LOG * 100) / 100;
export const stepLabel = (i: number) => stepLogCS(i).toFixed(2);

/** Right answers that pass a step, misses that end the test, E's per step at most. */
export const PER_STEP = 3;
export const RIGHT_TO_PASS = 2;
export const MISSES_TO_STOP = 2;

/** Viewing distance (Pelli-Robson uses 1 m) and letter size: 6/60 = 1.0 logMAR, so about 29 mm tall at 1 m. */
export const CONTRAST_DISTANCE_MM = 1000;
export const CONTRAST_LOGMAR = 1.0;

/** Contrast of a grey letter on white at step log CS: c = 10^-logCS. */
export const contrastOf = (logCS: number) => 10 ** -logCS;

/** sRGB encoding of a linear light value (0..1) to 0..1 (IEC 61966-2-1). */
export function srgbEncode(lin: number): number {
  return lin <= 0.0031308 ? 12.92 * lin : 1.055 * lin ** (1 / 2.4) - 0.055;
}

/** Exact sRGB grey value (0..255) of a letter with contrast c on a white page: luminance 1 - c, then encoded. */
export function greyFor(logCS: number): number {
  return Math.round(srgbEncode(1 - contrastOf(logCS)) * 255);
}

/** What optoTest needs from a step sequence; Staircase and ContrastRun both fit. */
export interface TrialEngine {
  next(): Trial | null;
  answer(a: Answer): void;
  undo(): void;
  history(): readonly Done[];
  result(): { line: string | null; trials: number };
}

export interface ContrastResult {
  /** Label of the finest step passed (e.g. "1.35"), null = not even the first step. */
  line: string | null;
  /** Log contrast sensitivity: the last step passed, null when none. */
  logCS: number | null;
  trials: number;
}

/**
 * Step sequence with the Staircase interface that optoTest drives. A step passes with 2 right answers (of up to 3)
 * and the test stops at the first step with 2 misses ("can't see" counts as a miss). Result = last step passed.
 */
export class ContrastRun implements TrialEngine {
  private done: Done[] = [];
  private pending: Trial | null = null;
  private step = 0;
  private right = 0;
  private wrong = 0;
  private last = -1;
  private over = false;

  constructor(private readonly rng: () => number = Math.random) {}

  private replay() {
    this.step = 0;
    this.right = 0;
    this.wrong = 0;
    this.last = -1;
    this.over = false;
    for (const d of this.done) this.apply(d.answer === d.dir);
  }

  private apply(correct: boolean) {
    if (this.over) return;
    if (correct) this.right++;
    else this.wrong++;
    if (this.right >= RIGHT_TO_PASS) {
      this.last = this.step;
      if (this.step === STEP_COUNT - 1) this.over = true;
      else {
        this.step++;
        this.right = 0;
        this.wrong = 0;
      }
    } else if (this.wrong >= MISSES_TO_STOP) this.over = true;
  }

  next(): Trial | null {
    if (this.over) return null;
    if (!this.pending) {
      const prev = this.done.at(-1)?.dir;
      const choices = DIRS.filter((d) => d !== prev);
      this.pending = { lineIdx: this.step, dir: choices[Math.floor(this.rng() * choices.length)] as Dir };
    }
    return this.pending;
  }

  answer(a: Answer) {
    const t = this.next();
    if (!t) return;
    this.done.push({ ...t, answer: a, phase: 'line' });
    this.pending = null;
    this.apply(a === t.dir);
  }

  undo() {
    const d = this.done.pop();
    if (!d) return;
    this.replay();
    this.pending = { lineIdx: d.lineIdx, dir: d.dir };
  }

  history(): readonly Done[] {
    return this.done;
  }

  result(): ContrastResult {
    return { line: this.last >= 0 ? stepLabel(this.last) : null, logCS: this.last >= 0 ? stepLogCS(this.last) : null, trials: this.done.length };
  }
}

export type ContrastBand = 'normal' | 'reduced' | 'clearly-reduced' | 'unsure';

/**
 * Lowest log CS still called normal, by age: 1.65 (adults under 60) and lower for older eyes, minus 0.15 for the
 * phone screen (see the header). Unknown age gets the middle value, so we do not flag people we cannot place.
 */
export function normalFloor(age: number | null): number {
  if (age === null) return 1.35;
  if (age < 60) return 1.5;
  if (age < 75) return 1.35;
  return 1.2;
}

/** Normal at or above the floor; reduced below it; clearly reduced two chart steps (0.30) or more below it. */
export function contrastBand(logCS: number | null, age: number | null): ContrastBand {
  if (logCS === null) return 'unsure';
  const floor = normalFloor(age);
  if (logCS >= floor - 1e-6) return 'normal';
  return logCS <= floor - 0.3 + 1e-6 ? 'clearly-reduced' : 'reduced';
}

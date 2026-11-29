/**
 * Simulated patients: virtual eyes with a known true acuity take the real staircase (web/src/staircase.ts).
 * This measures the test procedure, not people: it shows how much the line-by-line rules, guessing, lapses and
 * speech-recognition errors move the score away from the truth. It is not clinical validation (see
 * docs/VALIDATION-PLAN.md for the study against a clinic chart).
 *
 * Observer model, per E shown at line logMAR L to an eye with true threshold T (logMAR):
 *   seen = logistic((L - T) / slope)  → seen: says the right direction
 *   not seen: guesses a direction with probability pGuess (right 1 time in 4), else says "can't see"
 *   lapse: with probability lapse, answers at random whatever the size (blink, distraction)
 *   recogniser: a spoken answer is heard as a different direction with probability recogError
 * A borderline eye (web/src/borderline.ts) counts as NOT a pass: the family is asked to check that eye again.
 * Threshold T is where half the E's are seen. "True line" = the finest chart line with logMAR >= T.
 */
import { Staircase, seededRng, DIRS, type Answer } from '../web/src/staircase';
import { LINES, lineByName } from '../web/src/optics';
import { isBorderline } from '../web/src/borderline';

export interface SimOptions {
  n: number;
  seed: number;
  slope: number;
  pGuess: number;
  lapse: number;
  recogError: number;
  mode: 'threshold' | 'fixed';
  fixedLine?: string;
  passNeeded?: number;
  /** Range of true logMAR, uniform. */
  range: [number, number];
}

export const DEFAULTS: SimOptions = {
  n: 10_000,
  seed: 1,
  slope: 0.04,
  pGuess: 0.5,
  lapse: 0.02,
  recogError: 0,
  mode: 'threshold',
  range: [-0.1, 1.2],
};

export interface SimReport {
  options: SimOptions;
  eyes: number;
  /** Mean measured minus true line logMAR (positive = test says worse than truth). */
  bias: number;
  /** Share whose measured line is the true line or one next to it. */
  withinOneLine: number;
  exactLine: number;
  /** Referral at the pass line (default 6/12): truth = true logMAR worse than the pass line. */
  sensitivity: number;
  specificity: number;
  /** Eyes truly 6/18 or worse shown as a plain pass at 6/12 once borderline eyes are sent to a retest: the dangerous error. */
  falsePassSevere: number;
  /** The same error with no borderline rule (every measured pass counts as a pass): what the test did before. */
  falsePassSevereNoRule: number;
  /** Share of all eyes flagged borderline (each is asked to check that eye again). */
  borderlineShare: number;
  /** Share of truly passing eyes (true acuity at or better than the pass line) that the test would have passed but flagged borderline: the cost in extra retests. */
  borderlineOfTruePass: number;
  meanTrials: number;
  p95Trials: number;
}

function trueLineIdx(T: number): number {
  // finest line whose logMAR >= T; -1 when T is worse than 6/60
  let idx = -1;
  for (let i = 0; i < LINES.length; i++) if (LINES[i].logmar >= T - 1e-9) idx = i;
  return idx;
}

export function simulate(partial: Partial<SimOptions> = {}, passLine = '6/12'): SimReport {
  const o = { ...DEFAULTS, ...partial };
  const rng = seededRng(o.seed);
  const pass = lineByName(passLine).logmar;
  const severe = lineByName('6/18').logmar;
  let bias = 0,
    within = 0,
    exact = 0,
    tp = 0,
    fn = 0,
    tn = 0,
    fp = 0,
    sevN = 0,
    sevPass = 0,
    sevPassRaw = 0,
    bl = 0,
    truePassN = 0,
    truePassBl = 0;
  const trials: number[] = [];
  for (let i = 0; i < o.n; i++) {
    const T = o.range[0] + rng() * (o.range[1] - o.range[0]);
    const st = new Staircase({ mode: o.mode, fixedLine: o.fixedLine, passNeeded: o.passNeeded, rng });
    for (let tr = st.next(); tr; tr = st.next()) {
      const L = LINES[tr.lineIdx].logmar;
      let a: Answer;
      if (rng() < o.lapse) a = DIRS[Math.floor(rng() * 4)];
      else if (rng() < 1 / (1 + Math.exp(-(L - T) / o.slope))) a = tr.dir;
      else a = rng() < o.pGuess ? DIRS[Math.floor(rng() * 4)] : 'cantsee';
      if (a !== 'cantsee' && rng() < o.recogError) {
        const others = DIRS.filter((d) => d !== a);
        a = others[Math.floor(rng() * 3)];
      }
      st.answer(a);
    }
    const r = st.result();
    trials.push(r.trials);
    const rawPass = o.mode === 'fixed' ? r.passed : r.line !== null && r.logmar <= pass + 1e-9;
    const border = isBorderline(st, passLine);
    const measuredPass = rawPass && !border;
    if (border) bl++;
    const truthRefer = T > pass + 1e-9;
    if (!truthRefer) {
      truePassN++;
      if (rawPass && border) truePassBl++;
    }
    if (truthRefer) measuredPass ? fn++ : tp++;
    else measuredPass ? tn++ : fp++;
    if (T >= severe - 1e-9) {
      sevN++;
      if (measuredPass) sevPass++;
      if (rawPass) sevPassRaw++;
    }
    if (o.mode === 'threshold') {
      const ti = trueLineIdx(T);
      const mi = r.line === null ? -1 : LINES.findIndex((l) => l.name === r.line);
      const tl = ti < 0 ? 1.3 : LINES[ti].logmar;
      bias += r.logmar - tl;
      if (Math.abs(mi - ti) <= 1) within++;
      if (mi === ti) exact++;
    }
  }
  trials.sort((a, b) => a - b);
  const n = o.n;
  return {
    options: o,
    eyes: n,
    bias: o.mode === 'threshold' ? bias / n : NaN,
    withinOneLine: o.mode === 'threshold' ? within / n : NaN,
    exactLine: o.mode === 'threshold' ? exact / n : NaN,
    sensitivity: tp / Math.max(1, tp + fn),
    specificity: tn / Math.max(1, tn + fp),
    falsePassSevere: sevPass / Math.max(1, sevN),
    falsePassSevereNoRule: sevPassRaw / Math.max(1, sevN),
    borderlineShare: bl / n,
    borderlineOfTruePass: truePassBl / Math.max(1, truePassN),
    meanTrials: trials.reduce((s, x) => s + x, 0) / n,
    p95Trials: trials[Math.floor(n * 0.95)],
  };
}

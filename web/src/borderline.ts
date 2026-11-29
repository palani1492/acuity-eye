/**
 * "Borderline" eyes: results too close to call, so the family checks that eye again instead of trusting a pass.
 *
 * The staircase stops a line the moment it is decided, so a passed line always has exactly `passNeeded` right
 * answers and a failed line exactly `failAt` wrong ones. The margin is therefore the OPPOSITE count:
 *   a passed line is SHAKY when it had any wrong answer (3 of 5: 3 right with 1 or 2 wrong; clean = 3 right, 0 wrong);
 *   a failed line is SHAKY when it was one right answer short (3 of 5: 2 right, 3 wrong).
 *
 * An eye is borderline when its result is at the pass line or one line either side (index P-1, P, P+1) AND the
 * deciding line was shaky. Deciding line: the failed pass line (P) when the result is P-1; otherwise the passed
 * result line. Screener (one fixed line): that line.
 *
 * Why this rule, from the simulated-patient run (eval/results/patients.md, 10,000 eyes per row, 6/12 pass line):
 *  - "all 5 E's were needed" (the narrowest margin) cut the always-guesses severe false pass only from 1.74% to 1.02%;
 *    "any wrong on the deciding line" cuts it to 0.45% and typical answers from 0.11% to 0.04%.
 *  - A third rule, "probe E right but the full line then failed" (an unstable answer), added 6 to 18 points of
 *    retests and changed the severe false pass by less than 0.03 points, so it is left out.
 * The price: about a quarter of truly passing eyes are asked to check again (the same table lists it).
 * Conservative by design: borderline never shows green (verdict.ts); it asks for a second look at that eye.
 */
import { lineIndex } from './optics';
import type { Staircase } from './staircase';

/** Full-line answers per line index, rebuilt from the answer history (so undo and "no, left" stay exact). */
export function tallies(st: Staircase): Map<number, { right: number; wrong: number }> {
  const m = new Map<number, { right: number; wrong: number }>();
  for (const d of st.history()) {
    if (d.phase !== 'line') continue;
    const t = m.get(d.lineIdx) ?? { right: 0, wrong: 0 };
    if (d.answer === d.dir) t.right++;
    else t.wrong++;
    m.set(d.lineIdx, t);
  }
  return m;
}

/** True when this finished staircase run is too close to call at `passLine`. Pure: no randomness, safe for the simulator. */
export function isBorderline(st: Staircase, passLine: string): boolean {
  const cfg = st.config();
  const t = tallies(st);
  const shaky = (idx: number): boolean => {
    const l = t.get(idx);
    if (!l) return false;
    return l.right >= cfg.passNeeded ? l.wrong > 0 : l.right === cfg.passNeeded - 1;
  };
  if (cfg.mode === 'fixed') return shaky(cfg.fixedIdx);
  const P = lineIndex(passLine);
  const line = st.result().line;
  const R = line === null ? -1 : lineIndex(line);
  return R >= P - 1 && R <= P + 1 && shaky(R === P - 1 ? P : R);
}

/**
 * "Borderline" eyes: results too close to call, so the family checks that eye again instead of trusting a pass.
 *
 * The staircase stops a line the moment it is decided, so a passed line always has exactly `passNeeded` right
 * answers and a failed line exactly `failAt` wrong ones. The margin is therefore the OPPOSITE count. A line is
 * NARROW when all `perLine` E's were needed (right + wrong == perLine): the last E decided it.
 *   pass: passNeeded right and the most wrong answers a pass allows (3 of 5: 3 right, 2 wrong);
 *   fail: exactly one right answer short (3 of 5: 2 right, 3 wrong).
 *
 * An eye is borderline when its result is at the pass line or one line either side (index P-1, P, P+1) AND the
 * deciding line was narrow. Deciding line: the failed pass line (P) when the result is P-1; otherwise the passed
 * result line. Screener (one fixed line): that line.
 *
 * Two strictnesses, one constant (BORDERLINE_RULE), numbers from eval/results/patients.md (10,000 eyes, 6/12):
 *  - 'narrow' (default): fewer re-checks. About 9% of truly passing eyes are asked to check again; always-guesses
 *    severe false pass 1.89% -> 0.91%.
 *  - 'any-wrong': a passed deciding line with even one wrong answer also counts. Always-guesses 1.74% -> 0.45% (measured before the 5 Dec independent-draw change), but
 *    about 26% of truly passing eyes are asked to check again.
 * A third rule, "probe E right but the full line then failed", added 6 to 18 points of re-checks and moved the
 * severe false pass by under 0.03 points, so it is not used.
 * Conservative by design: borderline never shows green (verdict.ts); it asks for a second look at that eye.
 */
import { lineIndex } from './optics';
import type { StairConfig, StairEntry, StairResult } from './staircase';

/** What the rule reads: a Staircase or SymbolStair after the run. */
export interface Judged {
  history(): readonly StairEntry[];
  result(): StairResult;
  config(): StairConfig;
}

export type BorderlineRule = 'narrow' | 'any-wrong';
/** The rule the app uses. 'any-wrong' is the stricter one (more re-checks, fewer false passes). */
export const BORDERLINE_RULE: BorderlineRule = 'narrow';

/** Full-line answers per line index, rebuilt from the answer history (so undo and "no, left" stay exact). */
export function tallies(st: Judged): Map<number, { right: number; wrong: number }> {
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
export function isBorderline(st: Judged, passLine: string, rule: BorderlineRule = BORDERLINE_RULE): boolean {
  const cfg = st.config();
  const t = tallies(st);
  const shaky = (idx: number): boolean => {
    const l = t.get(idx);
    if (!l) return false;
    if (rule === 'narrow') return l.right + l.wrong >= cfg.perLine;
    return l.right >= cfg.passNeeded ? l.wrong > 0 : l.right === cfg.passNeeded - 1;
  };
  if (cfg.mode === 'fixed') return shaky(cfg.fixedIdx);
  const P = lineIndex(passLine);
  const line = st.result().line;
  const R = line === null ? -1 : lineIndex(line);
  return R >= P - 1 && R <= P + 1 && shaky(R === P - 1 ? P : R);
}

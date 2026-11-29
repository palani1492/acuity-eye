import { LINES, lineIndex } from './optics';

export type Dir = 'up' | 'down' | 'left' | 'right';
export type Answer = Dir | 'cantsee';
export const DIRS: readonly Dir[] = ['up', 'down', 'left', 'right'];

export interface StairOptions {
  /** 'threshold' finds the finest line; 'fixed' tests one pass line (screener). */
  mode?: 'threshold' | 'fixed';
  fixedLine?: string;
  /** E's per line. WHO: 5. */
  perLine?: number;
  /** Correct answers needed to pass a line. WHO: more than half (3 of 5). Indian school practice: 4 of 5. */
  passNeeded?: number;
  /** Finest line index the screen can draw truthfully (see screenfit.ts). Default: the last chart line, 6/6. */
  maxIdx?: number;
  rng?: () => number;
}

export interface Trial {
  lineIdx: number;
  dir: Dir;
}
export interface Done extends Trial {
  answer: Answer;
  phase: 'probe' | 'line';
}

/** One answered E as other modules read it: a right answer has `answer === dir`. */
export interface StairEntry {
  phase: 'probe' | 'line';
  lineIdx: number;
  dir: string;
  answer: string;
}
export interface StairConfig {
  mode: 'threshold' | 'fixed';
  perLine: number;
  passNeeded: number;
  fixedIdx: number;
}

export interface StairResult {
  /** Finest line passed, or null when even 6/60 was not passed. */
  line: string | null;
  /** logMAR of that line; 1.3 (about 6/120) stands for "worse than 6/60". */
  logmar: number;
  trials: number;
  /** Fixed mode: did the person pass the line? Threshold mode: always true when line is not null. */
  passed: boolean;
  /** True when the finest line passed is the last one this screen can draw and a finer chart line exists: "6/9 or better". */
  limited: boolean;
}

/** Mulberry32: small seeded RNG so tests and the sample run are reproducible. */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface State {
  phase: 'probe' | 'line' | 'done';
  idx: number;
  /** answers on the current line (line phase) */
  right: number;
  wrong: number;
  verdict: Map<number, 'pass' | 'fail'>;
  result: string | null;
}

/**
 * Line-by-line tumbling-E staircase.
 * Probe: one E per line from 6/60 down, until the first miss. Line phase: a full line (up to 5, stopping early)
 * at the missed line; pass → one line finer, fail → one line larger, until a passed line sits next to a failed
 * one (or the chart ends). Result = finest passed line. Undo replays the history, so self-correction is exact.
 */
export class Staircase {
  private readonly mode: 'threshold' | 'fixed';
  private readonly perLine: number;
  private readonly passNeeded: number;
  private readonly rng: () => number;
  private readonly fixedIdx: number;
  private readonly lastIdx: number;
  private done: Done[] = [];
  private pending: Trial | null = null;
  private s!: State;

  constructor(o: StairOptions = {}) {
    this.mode = o.mode ?? 'threshold';
    this.perLine = o.perLine ?? 5;
    this.passNeeded = o.passNeeded ?? Math.floor(this.perLine / 2) + 1;
    this.rng = o.rng ?? Math.random;
    this.lastIdx = Math.max(0, Math.min(o.maxIdx ?? LINES.length - 1, LINES.length - 1));
    this.fixedIdx = this.mode === 'fixed' ? lineIndex(o.fixedLine ?? '6/12') : -1;
    if (this.mode === 'fixed' && this.fixedIdx < 0) throw new Error(`unknown line ${o.fixedLine}`);
    this.replay();
  }

  private fresh(): State {
    return this.mode === 'fixed'
      ? { phase: 'line', idx: this.fixedIdx, right: 0, wrong: 0, verdict: new Map(), result: null }
      : { phase: 'probe', idx: 0, right: 0, wrong: 0, verdict: new Map(), result: null };
  }

  private replay() {
    this.s = this.fresh();
    for (const d of this.done) this.step(d.answer === d.dir);
  }

  private step(correct: boolean) {
    const s = this.s;
    if (s.phase === 'probe') {
      if (correct) {
        if (s.idx === this.lastIdx) this.startLine(s.idx);
        else s.idx++;
      } else this.startLine(s.idx);
      return;
    }
    if (s.phase !== 'line') return;
    if (correct) s.right++;
    else s.wrong++;
    const failAt = this.perLine - this.passNeeded + 1;
    if (s.right >= this.passNeeded) this.lineVerdict('pass');
    else if (s.wrong >= failAt) this.lineVerdict('fail');
  }

  private startLine(idx: number) {
    Object.assign(this.s, { phase: 'line', idx, right: 0, wrong: 0 });
  }

  private lineVerdict(v: 'pass' | 'fail') {
    const s = this.s;
    s.verdict.set(s.idx, v);
    if (this.mode === 'fixed') return this.finish(v === 'pass' ? LINES[s.idx].name : null);
    if (v === 'pass') {
      if (s.idx === this.lastIdx || s.verdict.get(s.idx + 1) === 'fail') return this.finish(LINES[s.idx].name);
      this.startLine(s.idx + 1);
    } else {
      if (s.idx === 0) return this.finish(null);
      if (s.verdict.get(s.idx - 1) === 'pass') return this.finish(LINES[s.idx - 1].name);
      this.startLine(s.idx - 1);
    }
  }

  private finish(line: string | null) {
    this.s.phase = 'done';
    this.s.result = line;
  }

  /** The E to show now, or null when the test is over. Stable until answer() or undo(). */
  next(): Trial | null {
    if (this.s.phase === 'done') return null;
    if (!this.pending) {
      const prev = this.done.at(-1)?.dir;
      const choices = DIRS.filter((d) => d !== prev);
      this.pending = { lineIdx: this.s.idx, dir: choices[Math.floor(this.rng() * choices.length)] };
    }
    return this.pending;
  }

  answer(a: Answer) {
    const t = this.next();
    if (!t) return;
    this.done.push({ ...t, answer: a, phase: this.s.phase === 'probe' ? 'probe' : 'line' });
    this.pending = null;
    this.step(a === t.dir);
  }

  /** Take back the last answer ("no, left"): the same E is shown again. */
  undo() {
    const last = this.done.pop();
    if (!last) return;
    this.replay();
    this.pending = { lineIdx: last.lineIdx, dir: last.dir };
  }

  isDone(): boolean {
    return this.s.phase === 'done';
  }

  history(): readonly Done[] {
    return this.done;
  }

  result(): StairResult {
    const line = this.s.result;
    const l = line ? LINES[lineIndex(line)] : null;
    const limited = line !== null && this.mode === 'threshold' && lineIndex(line) === this.lastIdx && this.lastIdx < LINES.length - 1;
    return { line, logmar: l ? l.logmar : 1.3, trials: this.done.length, passed: line !== null, limited };
  }

  /** Line rules this run used; borderline.ts reads them to judge how narrow each line's verdict was. */
  config(): StairConfig {
    return { mode: this.mode, perLine: this.perLine, passNeeded: this.passNeeded, fixedIdx: this.fixedIdx };
  }
}

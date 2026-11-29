/**
 * Chart types (PREVIEW, not yet validated): Sloan letters for adults who read English letters, and four own-design
 * pictures for children 3 to 6. The default chart stays the tumbling E (staircase.ts, main.ts `optotype`).
 *
 * Everything here is additive and lives outside staircase.ts: the E's Staircase only needs "right or wrong" per
 * trial, so SymbolStair drives it from outside. The symbol shown is picked here; a right answer is passed on as the
 * trial's own direction, a wrong one as any other direction. Line logic, undo and results stay one implementation.
 *
 * Glyph geometry: every symbol is a stroked skeleton path on the same 5x5 grid as the E, stroke width 1, so the
 * outer size (5 strokes) and the stroke weight equal the E's at every line. The shapes are our own drawings; they
 * follow the Sloan 5x5 proportions but are not copied from any font, and the pictures are not the LEA symbols.
 */
import { Staircase, DIRS, seededRng, type StairOptions, type StairResult, type StairEntry, type StairConfig } from './staircase';
import type { Light } from './verdict';
import type { Person } from './store';
import { h, svg } from './ui';

export type ChartType = 'e' | 'letters' | 'pictures';
export const CHART_TYPES: readonly ChartType[] = ['e', 'letters', 'pictures'];
export type PreviewChart = Exclude<ChartType, 'e'>;

export const isPreviewChart = (c: ChartType | undefined): c is PreviewChart => c === 'letters' || c === 'pictures';
/** Charts whose result is capped at amber with a "confirm with an eye check" note. Sloan letters are the clinic
 * (ETDRS) optotype and score exactly like the E, so only the own-design pictures chart stays a preview. */
export const isCappedChart = (c: ChartType | undefined): c is 'pictures' => c === 'pictures';
export const validChart = (c: unknown): c is ChartType => typeof c === 'string' && (CHART_TYPES as readonly string[]).includes(c);

/** Sloan's ten letters. */
export const SLOAN = ['C', 'D', 'H', 'K', 'N', 'O', 'R', 'S', 'V', 'Z'] as const;
export const PICTURES = ['house', 'ball', 'square', 'heart'] as const;

export interface ChartInfo {
  symbols: readonly string[];
  /** Chance of a right answer by pure guessing. */
  guess: number;
  /**
   * Right answers needed to pass a 5-symbol line (null = the E's own rule applies).
   * Letters 3 of 5: guessing at 1/10 passes a line with p = C(5,3)·0.1³·0.9² + 5·0.1⁴·0.9 + 0.1⁵ = 0.86%. That is
   * already below the E's 4 of 5 at 1/4 (1.56%), and well below the E's 3 of 5 (10.4%), so a looser rule costs no
   * more false passes than the E chart does. 4 of 5 would add little (0.05%) but would fail adults who misread one
   * letter of five (O/C/D, S/Z are the common swaps).
   * Pictures 4 of 5: guess 1/4 is the E's guess rate, so use the E screener's stricter rule (1.56%).
   */
  passNeeded: number | null;
}

export const CHARTS: Record<ChartType, ChartInfo> = {
  e: { symbols: DIRS, guess: 1 / 4, passNeeded: null },
  letters: { symbols: SLOAN, guess: 1 / 10, passNeeded: 3 },
  pictures: { symbols: PICTURES, guess: 1 / 4, passNeeded: 4 },
};

/** Chance that a line of `perLine` symbols is passed by guessing alone (binomial tail). */
export function guessPassChance(guess: number, perLine: number, passNeeded: number): number {
  const choose = (n: number, k: number) => {
    let r = 1;
    for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
    return r;
  };
  let p = 0;
  for (let k = passNeeded; k <= perLine; k++) p += choose(perLine, k) * guess ** k * (1 - guess) ** (perLine - k);
  return p;
}

// ---------- Glyphs ----------

interface Glyph {
  d: string;
  /** Filled shape instead of a stroked skeleton (V and Z, where a filled outline is the cleanest diagonal). */
  fill?: boolean;
  /** Corner style for stroked shapes (default round, which keeps the outline inside the 5x5 box). */
  join?: 'miter' | 'round';
}

/** Skeleton paths on a 5x5 grid, stroke 1 (so the centre line sits 0.5 inside the box edge). */
export const GLYPHS: Record<string, Glyph> = {
  C: { d: 'M4.949 2A2.5 2.5 0 1 0 4.949 3L3.914 3A1.5 1.5 0 1 1 3.914 2Z', fill: true },
  D: { d: 'M.5 0V5M0 .5H2.5A2 2 0 0 1 2.5 4.5H0' },
  H: { d: 'M.5 0V5M4.5 0V5M0 2.5H5' },
  K: { d: 'M.5 0V5M.5 2.5L5.2 -.5M.5 2.5L5.2 5.5' },
  N: { d: 'M.5 0V5M4.5 0V5M.5 .1L4.5 4.9' },
  O: { d: 'M2.5 .5A2 2 0 1 1 2.5 4.5A2 2 0 1 1 2.5 .5Z' },
  R: { d: 'M.5 0V5M0 .5H2.6A1.9 1.5 0 0 1 2.6 3.5H0M2.3 3.5L4.6 5.2' },
  S: { d: 'M4.5 1.5C4.5 .9 3.9 .5 2.5 .5 1.1 .5 .5 .9 .5 1.5 .5 2.2 1.4 2.5 2.5 2.5 3.6 2.5 4.5 2.8 4.5 3.5 4.5 4.1 3.9 4.5 2.5 4.5 1.1 4.5 .5 4.1 .5 3.5' },
  V: { d: 'M0 0H1.1L2.5 3.7L3.9 0H5L3 5H2Z', fill: true },
  Z: { d: 'M0 0H5V1L1.6 4H5V5H0V4L3.4 1H0Z', fill: true },
  // Pictures: house, ball, square, heart. Same 5x5 box and stroke 1 as the letters and the E.
  house: { d: 'M.5 2.7L2.5 .72L4.5 2.7V4.5H.5Z', join: 'miter' },
  ball: { d: 'M2.5 .5A2 2 0 1 1 2.5 4.5A2 2 0 1 1 2.5 .5Z' },
  square: { d: 'M.5 .5H4.5V4.5H.5Z', join: 'miter' },
  heart: { d: 'M2.5 4.5L.9 2.9C.4 2.4 .4 1.2 .9 .8 1.3 .4 2.3 .5 2.5 1.4 2.7.5 3.7.4 4.1.8 4.6 1.2 4.6 2.4 4.1 2.9Z' },
};

/** One symbol at `sizePx` (full height, like the E). Overflow beyond the 5x5 box is clipped by the root svg. */
export function symbolSvg(sym: string, sizePx: number): SVGSVGElement {
  const g = GLYPHS[sym];
  if (!g) throw new Error(`unknown symbol ${sym}`);
  const paint = g.fill ? 'fill="currentColor" stroke="none"' : `fill="none" stroke="currentColor" stroke-width="1" stroke-linejoin="${g.join ?? 'round'}"`;
  return svg(`<svg viewBox="0 0 5 5" width="${sizePx}" height="${sizePx}" aria-hidden="true" data-symbol="${sym}"><path d="${g.d}" ${paint}/></svg>`);
}

// ---------- Staircase over symbols ----------

/** What optoTest needs from a staircase. Staircase (E) and SymbolStair both fit; `dir` holds the symbol shown. */
export interface StairLike {
  next(): { lineIdx: number; dir: string } | null;
  answer(a: string): void;
  undo(): void;
  history(): readonly StairEntry[];
  result(): StairResult;
  isDone(): boolean;
  /** Line rules of this run (borderline.ts reads them). */
  config(): StairConfig;
}

export class SymbolStair implements StairLike {
  private readonly st: Staircase;
  private readonly alphabet: readonly string[];
  private readonly symRng: () => number;
  /** Symbol of every answered trial, aligned with st.history(). */
  private syms: string[] = [];
  private answers: string[] = [];
  private pending: string | null = null;

  constructor(
    chart: PreviewChart,
    o: StairOptions & { seed?: number } = {},
  ) {
    const info = CHARTS[chart];
    this.alphabet = info.symbols;
    const base = o.seed ?? Math.floor(Math.random() * 2 ** 31);
    this.symRng = seededRng(base + 7919);
    this.st = new Staircase({ ...o, passNeeded: info.passNeeded ?? o.passNeeded, rng: seededRng(base) });
  }

  next() {
    const t = this.st.next();
    if (!t) return null;
    if (!this.pending) {
      const prev = this.syms.at(-1);
      const choices = this.alphabet.filter((s) => s !== prev);
      this.pending = choices[Math.floor(this.symRng() * choices.length)];
    }
    return { lineIdx: t.lineIdx, dir: this.pending };
  }

  answer(a: string) {
    const t = this.next();
    if (!t) return;
    const real = this.st.next()!.dir;
    this.st.answer(a === t.dir ? real : a === 'cantsee' ? 'cantsee' : (DIRS.find((d) => d !== real) ?? 'cantsee'));
    this.syms.push(t.dir);
    this.answers.push(a);
    this.pending = null;
  }

  /** Take back the last answer: the same symbol is shown again. */
  undo() {
    const sym = this.syms.pop();
    if (sym === undefined) return;
    this.answers.pop();
    this.st.undo();
    this.pending = sym;
  }

  isDone() {
    return this.st.isDone();
  }
  history() {
    return this.st.history().map((d, i) => ({ ...d, dir: this.syms[i], answer: this.answers[i] }));
  }
  result() {
    return this.st.result();
  }
  config() {
    return this.st.config();
  }
}

// ---------- Result rules ----------

/** A preview chart can never give a green on its own: green becomes amber ("for information"). */
export function capLight(p: Pick<Person, 'chart'>, light: Light): Light {
  return isCappedChart(p.chart) && light === 'green' ? 'amber' : light;
}

// ---------- Keypad ----------

/** Letter keys on a keyboard answer the letters chart. */
export function symbolFromKey(chart: ChartType, key: string): string | 'cantsee' | 'undo' | null {
  if (key === 'Backspace') return 'undo';
  if (key === ' ') return 'cantsee';
  if (chart === 'letters') {
    const k = key.toUpperCase();
    return (SLOAN as readonly string[]).includes(k) ? k : null;
  }
  if (chart === 'pictures') {
    const i = Number(key) - 1;
    return Number.isInteger(i) && i >= 0 && i < PICTURES.length ? PICTURES[i] : null;
  }
  return null;
}


/**
 * Keypad for a preview chart. Same attributes as the E pad (`.pad`, `data-answer`) so the tests and the
 * styles carry over. Letters: 10 letter keys. Pictures: 4 picture cards. Both end with "can't see".
 */
export function symbolPad(chart: PreviewChart, choose: (a: string) => () => void, label: (sym: string) => string, cantsee: string): HTMLElement {
  const keys = CHARTS[chart].symbols.map((sym) =>
    chart === 'letters'
      ? h('button', { class: 'sym', 'data-answer': sym, 'aria-label': sym, onclick: choose(sym) }, h('span', { 'aria-hidden': 'true' }, sym))
      : h('button', { class: 'sym', 'data-answer': sym, 'aria-label': label(sym), onclick: choose(sym) }, symbolSvg(sym, 40), h('small', {}, label(sym))),
  );
  return h('div', { class: `pad sympad ${chart}`, 'data-testid': 'pad', 'data-chart': chart }, ...keys, h('button', { class: 'cantsee', 'data-answer': 'cantsee', onclick: choose('cantsee') }, cantsee));
}

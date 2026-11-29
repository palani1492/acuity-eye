import { seededRng } from './staircase';

/**
 * Original pseudo-isochromatic colour-vision plates (Ishihara-style, not copies).
 *
 * Colour reasoning
 * - 'rg': a protan/deutan person collapses red/orange/olive/green hues onto a
 *   roughly yellow-brown axis and mostly sees only luminance. So figure (reds and
 *   oranges) and background (olive/yellow-greens) are picked from that confusion
 *   family and each dot's lightness is solved so its relative luminance Y equals the
 *   same target for both groups. Every dot then gets random +-9% luminance jitter,
 *   so luminance cannot reveal the digit; only hue can.
 * - 'demo': dark figure on a light background (large luminance gap), readable with
 *   any colour vision. If this is missed, the person likely did not understand the
 *   task or cannot see the screen, so the colour result is unreliable.
 *
 * Screening heuristics only, not a diagnosis (see scoreColour).
 */

export type PlateKind = 'demo' | 'rg';
export interface Plate {
  kind: PlateKind;
  digit: number;
  svg: string;
}

// ---- digit mask: 7-segment shape in the unit square ----
type Rect = [number, number, number, number]; // x0,y0,x1,y1
const TX = 0.33; // vertical-stroke thickness
const TY = 0.2; // horizontal-stroke thickness
const SEG: Record<string, Rect> = {
  a: [0, 0, 1, TY],
  g: [0, 0.5 - TY / 2, 1, 0.5 + TY / 2],
  d: [0, 1 - TY, 1, 1],
  f: [0, 0, TX, 0.5 + TY / 2],
  b: [1 - TX, 0, 1, 0.5 + TY / 2],
  e: [0, 0.5 - TY / 2, TX, 1],
  c: [1 - TX, 0.5 - TY / 2, 1, 1],
};
const DIGIT_SEGS: Record<number, string> = {
  1: 'bc',
  2: 'abged',
  3: 'abgcd',
  4: 'fgbc',
  5: 'afgcd',
  6: 'afgedc',
  7: 'abc',
  8: 'abcdefg',
  9: 'abcdfg',
};
// digit box inside the 100x100 plate
const BX = 27, BY = 17, BW = 46, BH = 66;

function inDigit(digit: number, x: number, y: number): boolean {
  const u = (x - BX) / BW;
  const v = (y - BY) / BH;
  if (u < 0 || u > 1 || v < 0 || v > 1) return false;
  for (const s of DIGIT_SEGS[digit]) {
    const [x0, y0, x1, y1] = SEG[s];
    if (u >= x0 && u <= x1 && v >= y0 && v <= y1) return true;
  }
  return false;
}

// ---- colour maths ----
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

/** Relative luminance (Rec.709) of an sRGB triple in 0..1. */
export function luminance(r: number, g: number, b: number): number {
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function hsl(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)];
}

/** Hex colour of the given hue/saturation whose relative luminance is ~targetY. */
function colourAtY(h: number, s: number, targetY: number): string {
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    const [r, g, b] = hsl(h, s, mid);
    if (luminance(r, g, b) < targetY) lo = mid; else hi = mid;
  }
  const [r, g, b] = hsl(h, s, (lo + hi) / 2);
  const hx = (c: number) => Math.round(Math.max(0, Math.min(1, c)) * 255).toString(16).padStart(2, '0');
  return `#${hx(r)}${hx(g)}${hx(b)}`;
}

/** Parse '#rrggbb' to relative luminance (used by tests). */
export function hexLuminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return luminance((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

// hue ranges (degrees) and saturation
const RG_FIGURE: [number, number][] = [[2, 28]]; // reds to orange
const RG_BG: [number, number][] = [[62, 110]]; // olive / yellow-green to green
const RG_Y = 0.22; // shared target luminance
const JITTER = 0.09; // +-9% luminance per dot

interface Dot { x: number; y: number; r: number }

function pack(rng: () => number): Dot[] {
  const dots: Dot[] = [];
  const CELL = 4, N = 26;
  const grid: number[][] = Array.from({ length: N * N }, () => []);
  const GAP = 0.35;
  const R = 48.5;
  const radii: number[] = [];
  for (let r = 1.9; r >= 0.65; r *= 0.94) radii.push(r);
  for (const r of radii) {
    const tries = 2500;
    for (let t = 0; t < tries; t++) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * (R - r);
      const x = 50 + Math.cos(a) * d, y = 50 + Math.sin(a) * d;
      const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
      let ok = true;
      for (let i = Math.max(0, gx - 2); i <= Math.min(N - 1, gx + 2) && ok; i++) {
        for (let j = Math.max(0, gy - 2); j <= Math.min(N - 1, gy + 2) && ok; j++) {
          for (const k of grid[i * N + j]) {
            const o = dots[k];
            const dx = o.x - x, dy = o.y - y, m = o.r + r + GAP;
            if (dx * dx + dy * dy < m * m) { ok = false; break; }
          }
        }
      }
      if (!ok) continue;
      dots.push({ x, y, r });
      grid[gx * N + gy].push(dots.length - 1);
    }
  }
  return dots;
}

export function makePlate(kind: PlateKind, digit: number, seed: number): Plate {
  const rng = seededRng(seed * 2654435761 + digit * 97 + (kind === 'rg' ? 1 : 0));
  const dots = pack(rng);
  const pick = (ranges: [number, number][]) => {
    const [a, b] = ranges[Math.floor(rng() * ranges.length)];
    return a + rng() * (b - a);
  };
  const out: string[] = [];
  for (const d of dots) {
    const fig = inDigit(digit, d.x, d.y);
    const jit = 1 + (rng() * 2 - 1) * JITTER;
    let fill: string;
    if (kind === 'rg') {
      fill = colourAtY(fig ? pick(RG_FIGURE) : pick(RG_BG), 0.7 + rng() * 0.15, RG_Y * jit);
    } else {
      // demo: dark blue-green figure on pale warm background
      fill = fig
        ? colourAtY(200 + rng() * 40, 0.5, 0.05 * jit)
        : colourAtY(35 + rng() * 25, 0.55, 0.6 * jit);
    }
    out.push(`<circle cx="${d.x.toFixed(2)}" cy="${d.y.toFixed(2)}" r="${d.r.toFixed(2)}" fill="${fill}"/>`);
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-label="Colour plate">` +
    out.join('') + '</svg>';
  return { kind, digit, svg };
}

/** Same geometry helpers exposed for tests. */
export function plateDots(kind: PlateKind, digit: number, seed: number): { x: number; y: number; r: number; fill: string; fig: boolean }[] {
  const p = makePlate(kind, digit, seed);
  const re = /cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)" fill="(#[0-9a-f]{6})"/g;
  const res = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(p.svg))) {
    const x = +m[1], y = +m[2];
    res.push({ x, y, r: +m[3], fill: m[4], fig: inDigit(digit, x, y) });
  }
  return res;
}

/** 6 plates: demo first, then 5 rg; digits all distinct (so none repeat consecutively). */
export function plateSet(seed: number): Plate[] {
  const rng = seededRng(seed ^ 0x9e3779b9);
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  for (let i = digits.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [digits[i], digits[j]] = [digits[j], digits[i]];
  }
  return digits.slice(0, 6).map((d, i) => makePlate(i === 0 ? 'demo' : 'rg', d, seed + i * 7919 + 1));
}

/**
 * Screening heuristics (not a diagnosis):
 * - demo plate missed -> 'unreliable' (person did not follow the task or the screen is poor).
 * - 2 or more of the 5 rg plates missed -> 'possible-rg' (suggest a clinical test).
 * - otherwise 'normal'. One miss is tolerated as a slip.
 * A null answer ("can't see a number") counts as a miss.
 */
export function scoreColour(
  answers: (number | null)[],
  plates: Plate[],
): { demoOk: boolean; rgMissed: number; result: 'normal' | 'possible-rg' | 'unreliable' } {
  let demoOk = true;
  let rgMissed = 0;
  plates.forEach((p, i) => {
    const ok = answers[i] === p.digit;
    if (p.kind === 'demo') { if (!ok) demoOk = false; }
    else if (!ok) rgMissed++;
  });
  const result = !demoOk ? 'unreliable' : rgMissed >= 2 ? 'possible-rg' : 'normal';
  return { demoOk, rgMissed, result };
}

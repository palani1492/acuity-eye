/**
 * Can this screen draw each chart line truthfully? A tumbling E is five strokes tall; the gaps between its arms are
 * one stroke wide. Pixels are the only thing a screen can draw:
 *  - Under MIN_STROKE_DEV_PX (2) device pixels the arms and the gaps cannot both be drawn: a 1 px stroke is drawn
 *    1 px or blurred to 2 px depending on where the E sits, so the line is not the size it claims. Research charts
 *    (FrACT, WHOeyes) also keep strokes to whole pixels and refuse the sizes a display cannot render.
 *    So that line is not tested; the finest testable line becomes the end of the chart, and a pass there is
 *    reported as "6/9 or better (screen can't show smaller)".
 *  - Above that, the stroke is snapped to a whole number of device pixels when this changes the size by less than
 *    SNAP_TOLERANCE (10%, a fifth of the step between two chart lines); otherwise the exact size is drawn.
 * Inputs: pxPerMm = CSS px per mm from the card calibration; dpr = devicePixelRatio. Device px per mm = pxPerMm · dpr.
 */
import { LINES, letterHeightMm } from './optics';

export const MIN_STROKE_DEV_PX = 2;
export const SNAP_TOLERANCE = 0.1;

export interface LinePlan {
  name: string;
  /** E height to draw, CSS px (snapped when that is within tolerance). */
  heightCss: number;
  /** Stroke width as drawn, device px. */
  strokeDev: number;
  snapped: boolean;
  testable: boolean;
}

export interface FitPlan {
  lines: LinePlan[];
  /** Index of the finest testable line (the chart's end). At least 0. */
  maxIdx: number;
  /** True when the chart had to stop before the last line (6/6). */
  limited: boolean;
}

export function planLines(pxPerMm: number, dpr: number, distanceMm: number): FitPlan {
  const lines = LINES.map((l): LinePlan => {
    const exact = letterHeightMm(l.logmar, distanceMm) * pxPerMm;
    const strokeExact = (exact / 5) * dpr;
    const rounded = Math.round(strokeExact);
    const snap = rounded >= 1 && Math.abs(rounded - strokeExact) / strokeExact < SNAP_TOLERANCE;
    const strokeDev = snap ? rounded : strokeExact;
    return {
      name: l.name,
      heightCss: snap ? (rounded * 5) / dpr : exact,
      strokeDev,
      snapped: snap,
      testable: strokeDev >= MIN_STROKE_DEV_PX - 1e-9,
    };
  });
  // Lines get finer one by one, so testable ones are a block from the top. Never fewer than the first line.
  let maxIdx = 0;
  while (maxIdx + 1 < lines.length && lines[maxIdx + 1].testable) maxIdx++;
  return { lines, maxIdx, limited: maxIdx < lines.length - 1 };
}

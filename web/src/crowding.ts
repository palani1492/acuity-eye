/**
 * Crowding frame: a thin black square drawn round every tumbling E (WHOeyes, ETDRS and Peek style). Neighbouring
 * contours make a letter harder to read, so a framed E measures acuity the way a full chart line does, and a child
 * cannot pass a line by guessing the one E on a blank screen.
 *
 * Geometry (E height h, stroke s = h / 5):
 *   frame line width = s, gap between the E and the frame = h / 2, frame outer side = h + 2·gap + 2·line = 2.4 h.
 * Big E's (6/60, 6/36 at 3 m) do not fit a phone screen that way. The E is never shrunk. In order:
 *   1. shrink the frame line (down to 1 px, or less only if s itself is under 1 px),
 *   2. then the gap (down to one stroke, s),
 *   3. if it still does not fit, draw no frame for that line.
 * All values are CSS px. The frame is drawn in the same SVG as the E, so its size stays exact.
 */

export interface Frame {
  /** False: no frame for this line (it cannot fit). */
  framed: boolean;
  /** E height, unchanged. */
  height: number;
  /** Frame line width. */
  line: number;
  /** Space between the E and the inner edge of the frame. */
  gap: number;
  /** Side of the whole SVG: the E alone when unframed, else the frame's outer side. */
  side: number;
}

const MIN_LINE_PX = 1;

export function crowdingFrame(height: number, avail: number): Frame {
  const stroke = height / 5;
  const bare: Frame = { framed: false, height, line: 0, gap: 0, side: height };
  let line = stroke;
  let gap = height / 2;
  if (height + 2 * gap + 2 * line > avail + 1e-9) {
    const minLine = Math.min(stroke, MIN_LINE_PX);
    line = Math.max(minLine, (avail - height - 2 * gap) / 2);
    if (height + 2 * gap + 2 * line > avail + 1e-9) {
      gap = (avail - height - 2 * line) / 2;
      if (gap < stroke - 1e-9) return bare;
    }
  }
  return { framed: true, height, line, gap, side: height + 2 * gap + 2 * line };
}

/**
 * SVG markup for one symbol (`inner`, drawn on a 5x5 grid: one unit = one stroke) with its frame. The viewBox grows
 * round it, so 1 grid unit is always `height / 5` px whatever the frame needs. `attrs` go on the root <svg>.
 * `avail` = the largest square the stage can hold, in CSS px.
 */
export function framedSvg(inner: string, height: number, avail: number, attrs = ''): { svg: string; frame: Frame } {
  const f = crowdingFrame(height, avail);
  const u = height / 5;
  const pad = (f.gap + f.line) / u;
  const box = 5 + 2 * pad;
  const frame = f.framed
    ? `<rect data-testid="crowd-frame" x="${num(-pad + f.line / u / 2)}" y="${num(-pad + f.line / u / 2)}" width="${num(box - f.line / u)}" height="${num(box - f.line / u)}" fill="none" stroke="currentColor" stroke-width="${num(f.line / u)}"/>`
    : '';
  const o = f.framed ? -pad : 0;
  const side = f.framed ? box : 5;
  const svg = `<svg viewBox="${num(o)} ${num(o)} ${num(side)} ${num(side)}" width="${num(f.side)}" height="${num(f.side)}" ${attrs} aria-hidden="true">${frame}${inner}</svg>`;
  return { svg, frame: f };
}

/** One tumbling E, arms turned `rotation` degrees, with its frame. */
export function framedEsvg(height: number, rotation: number, avail: number): { svg: string; frame: Frame } {
  const e = `<path class="e" d="M0 0H5V1H1V2H5V3H1V4H5V5H0Z" fill="currentColor" transform="rotate(${rotation} 2.5 2.5)"/>`;
  return framedSvg(e, height, avail, 'shape-rendering="crispEdges"');
}

const num = (x: number) => String(Math.round(x * 1e4) / 1e4);

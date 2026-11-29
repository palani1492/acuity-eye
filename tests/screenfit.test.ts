import { describe, it, expect } from 'vitest';
import { planLines, MIN_STROKE_DEV_PX, SNAP_TOLERANCE } from '../web/src/screenfit';
import { LINES, letterHeightMm } from '../web/src/optics';

/** CSS px per mm for a screen of `ppi` device pixels per inch at pixel ratio `dpr`. */
const pxPerMm = (ppi: number, dpr: number) => ppi / dpr / 25.4;

describe('screen limit', () => {
  // [ppi, dpr]: a basic 160 ppi tablet, a 270 ppi mid phone, a 460 ppi flagship (3x).
  for (const [ppi, dpr] of [[160, 1], [270, 2], [460, 3]] as const)
    for (const d of [3000, 2000])
      it(`${ppi} ppi at ${d / 1000} m draws every line down to 6/6`, () => {
        const plan = planLines(pxPerMm(ppi, dpr), dpr, d);
        expect(plan.limited).toBe(false);
        expect(plan.maxIdx).toBe(LINES.length - 1);
        expect(plan.lines.every((l) => l.testable && l.strokeDev >= MIN_STROKE_DEV_PX)).toBe(true);
      });

  it('a very low-resolution screen (60 ppi) at 2 m cannot draw 6/6: the chart ends at 6/9', () => {
    const plan = planLines(pxPerMm(60, 1), 1, 2000);
    expect(plan.lines[6].testable).toBe(false);
    expect(plan.lines[6].strokeDev).toBeLessThan(MIN_STROKE_DEV_PX);
    expect(plan.lines[5].testable).toBe(true);
    expect(LINES[plan.maxIdx].name).toBe('6/9');
    expect(plan.limited).toBe(true);
  });

  it('a 40 ppi screen at 2 m ends at 6/12; the same screen at 3 m reaches 6/9', () => {
    expect(LINES[planLines(pxPerMm(40, 1), 1, 2000).maxIdx].name).toBe('6/12');
    expect(LINES[planLines(pxPerMm(40, 1), 1, 3000).maxIdx].name).toBe('6/9');
  });

  it('never leaves the chart empty, whatever the screen', () => {
    expect(planLines(0.5, 1, 2000).maxIdx).toBe(0);
  });

  it('snaps the stroke to whole device pixels when the size changes by under 10%', () => {
    const plan = planLines(10, 1, 3000); // 6/60: stroke 87.26 px
    expect(plan.lines[0].snapped).toBe(true);
    expect(plan.lines[0].strokeDev).toBe(87);
    expect(plan.lines[0].heightCss).toBe(435);
    for (const l of plan.lines) {
      const exact = letterHeightMm(LINES[plan.lines.indexOf(l)].logmar, 3000) * 10;
      if (l.snapped) {
        expect(Number.isInteger(l.strokeDev)).toBe(true);
        expect(Math.abs(l.heightCss - exact) / exact).toBeLessThan(SNAP_TOLERANCE);
      }
    }
  });

  it('a 3x screen snaps in device pixels, not CSS pixels', () => {
    const plan = planLines(pxPerMm(460, 3), 3, 3000);
    for (const l of plan.lines) if (l.snapped) expect(Number.isInteger(Math.round(l.strokeDev * 1e6) / 1e6)).toBe(true);
    expect(plan.lines.some((l) => l.snapped)).toBe(true);
  });

  it('draws the exact size when whole pixels would be 10% or more off', () => {
    // Choose a scale where the 6/9 stroke is 2.5 device px: rounding to 2 or 3 is a 20% error.
    const h = letterHeightMm(LINES[5].logmar, 3000);
    const px = (2.5 * 5) / h;
    const l = planLines(px, 1, 3000).lines[5];
    expect(l.snapped).toBe(false);
    expect(l.heightCss).toBeCloseTo(h * px, 6);
    expect(l.strokeDev).toBeCloseTo(2.5, 6);
  });
});

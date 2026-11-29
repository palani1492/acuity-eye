import { describe, it, expect } from 'vitest';
import { blurPx, sceneSvg, coloursSvg, DEUTAN_MATRIX } from '../web/src/simulate';
import { lineByName } from '../web/src/optics';

describe('see-what-they-see blur', () => {
  it('is zero at 6/6 and for better-than-6/6 or bad input', () => {
    expect(blurPx(0)).toBe(0);
    expect(blurPx(-0.1)).toBe(0);
    expect(blurPx(NaN)).toBe(0);
  });
  it('grows with logMAR, line by line', () => {
    const r = ['6/6', '6/9', '6/12', '6/18', '6/24'].map((l) => blurPx(lineByName(l).logmar));
    for (let i = 1; i < r.length; i++) expect(r[i]).toBeGreaterThan(r[i - 1]);
  });
  it('is capped and scales with the scene', () => {
    expect(blurPx(1.5)).toBe(blurPx(3));
    expect(blurPx(1, 2)).toBeCloseTo(2 * blurPx(1), 6);
  });
  it('scenes carry the blur and the deuteranopia matrix', () => {
    expect(sceneSvg(0)).not.toContain('feGaussianBlur');
    expect(sceneSvg(2.5)).toContain('stdDeviation="2.50"');
    expect(coloursSvg(true, { red: 'R', green: 'G' })).toContain(DEUTAN_MATRIX);
    expect(coloursSvg(false, { red: 'R', green: 'G' })).not.toContain('feColorMatrix');
  });
});

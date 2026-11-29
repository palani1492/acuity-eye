import { describe, it, expect } from 'vitest';
import { blurPx, sceneSvg, cataractParams, otherSceneSvg, showCataractView } from '../web/src/simulate';

describe('cataract-style view', () => {
  it('grows with logMAR within sane limits', () => {
    const a = cataractParams(0.18);
    const b = cataractParams(0.6);
    const c = cataractParams(1.5);
    expect(b.blur).toBeGreaterThan(a.blur);
    expect(b.haze).toBeGreaterThan(a.haze);
    expect(b.contrast).toBeLessThan(a.contrast);
    expect(b.yellow).toBeGreaterThan(a.yellow);
    expect(c.haze).toBeLessThanOrEqual(0.4);
    expect(c.contrast).toBeGreaterThanOrEqual(0.55);
    expect(c.yellow).toBeLessThanOrEqual(0.32);
    expect(cataractParams(NaN).blur).toBe(0);
    expect(cataractParams(-1).haze).toBeCloseTo(0.1, 6);
  });
  it('is softer than plain refractive blur at the same logMAR', () => {
    expect(cataractParams(0.6).blur).toBeLessThan(blurPx(0.6));
  });
  it('the scene carries blur, a colour matrix that cuts blue most, and a haze veil', () => {
    const { blur, ...veil } = cataractParams(0.6);
    const svg = sceneSvg(blur, veil);
    expect(svg).toContain('data-cataract="1"');
    expect(svg).toContain('feColorMatrix');
    expect(svg).toContain('feGaussianBlur');
    expect(svg).toContain(`fill-opacity="${veil.haze.toFixed(2)}"`);
    const m = svg.match(/values="([^"]+)"/)![1].split(/\s+/).map(Number);
    expect(m[12]).toBeLessThan(m[0]); // blue gain below red gain: yellowing
    expect(sceneSvg(2)).not.toContain('data-cataract');
  });
  it('shows when the pinhole did not help, or at 50+ with reduced vision, never when all pass', () => {
    const eye = (line: string | null, logmar: number, pin?: [string, number]) => ({ line, logmar, trials: 9, ...(pin ? { pinhole: { line: pin[0], logmar: pin[1], trials: 9 } } : {}) });
    expect(showCataractView({ age: 30, right: eye('6/24', 0.6, ['6/24', 0.6]), left: eye('6/6', 0) }, '6/12')).toBe(true);
    expect(showCataractView({ age: 30, right: eye('6/24', 0.6, ['6/9', 0.18]), left: eye('6/6', 0) }, '6/12')).toBe(false);
    expect(showCataractView({ age: 56, right: eye('6/24', 0.6, ['6/9', 0.18]), left: eye('6/6', 0) }, '6/12')).toBe(true);
    expect(showCataractView({ age: 70, right: eye('6/6', 0), left: eye('6/6', 0) }, '6/12')).toBe(false);
    expect(showCataractView({ age: 30, right: eye(null, 1.2), left: eye('6/6', 0) }, '6/12')).toBe(true);
  });
  it('general examples are labelled by kind', () => {
    expect(otherSceneSvg('tunnel')).toContain('data-other="tunnel"');
    expect(otherSceneSvg('blot')).toContain('data-other="blot"');
  });
});

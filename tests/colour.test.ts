import { describe, it, expect } from 'vitest';
import { makePlate, plateSet, scoreColour, plateDots, hexLuminance } from '../web/src/colour';

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
const lums = (kind: 'demo' | 'rg', digit: number, seed: number) => {
  const d = plateDots(kind, digit, seed);
  return {
    fig: mean(d.filter((x) => x.fig).map((x) => hexLuminance(x.fill))),
    bg: mean(d.filter((x) => !x.fig).map((x) => hexLuminance(x.fill))),
  };
};

describe('colour plates', () => {
  it('is deterministic by seed', () => {
    expect(makePlate('rg', 5, 42).svg).toBe(makePlate('rg', 5, 42).svg);
    expect(makePlate('rg', 5, 42).svg).not.toBe(makePlate('rg', 5, 43).svg);
    expect(plateSet(7).map((p) => p.svg)).toEqual(plateSet(7).map((p) => p.svg));
  });
  it('has 400-900 dots and a viewBox svg', () => {
    for (const d of [1, 5, 8]) {
      const p = makePlate('rg', d, 3);
      expect(p.svg.startsWith('<svg')).toBe(true);
      expect(p.svg).toContain('viewBox="0 0 100 100"');
      const n = plateDots('rg', d, 3).length;
      expect(n).toBeGreaterThanOrEqual(400);
      expect(n).toBeLessThanOrEqual(900);
    }
  });
  it('has no overlapping circles', () => {
    const d = plateDots('rg', 6, 11);
    for (let i = 0; i < d.length; i++) {
      for (let j = i + 1; j < d.length; j++) {
        const dist = Math.hypot(d[i].x - d[j].x, d[i].y - d[j].y);
        expect(dist).toBeGreaterThanOrEqual(d[i].r + d[j].r - 0.05);
      }
      expect(Math.hypot(d[i].x - 50, d[i].y - 50) + d[i].r).toBeLessThanOrEqual(48.6);
    }
  }, 20_000);
  it('digit covers 12-40% of dots for every digit', () => {
    for (let dg = 1; dg <= 9; dg++) {
      const d = plateDots('rg', dg, 5);
      const f = d.filter((x) => x.fig).length / d.length;
      expect(f).toBeGreaterThan(0.12);
      expect(f).toBeLessThan(0.4);
    }
  });
  it('rg figure/background luminance within 6%, demo >30% apart', () => {
    for (const seed of [1, 2, 3]) {
      const a = lums('rg', 4, seed);
      expect(Math.abs(a.fig - a.bg) / Math.max(a.fig, a.bg)).toBeLessThan(0.06);
      const b = lums('demo', 4, seed);
      expect(Math.abs(b.fig - b.bg) / Math.max(b.fig, b.bg)).toBeGreaterThan(0.3);
    }
  });
  it('plateSet: 6 plates, demo first, no consecutive repeats', () => {
    for (const seed of [1, 2, 3, 99]) {
      const s = plateSet(seed);
      expect(s).toHaveLength(6);
      expect(s[0].kind).toBe('demo');
      expect(s.slice(1).every((p) => p.kind === 'rg')).toBe(true);
      for (let i = 1; i < 6; i++) expect(s[i].digit).not.toBe(s[i - 1].digit);
    }
  });
  it('scoreColour', () => {
    const s = plateSet(1);
    const d: (number | null)[] = s.map((p) => p.digit);
    expect(scoreColour(d, s)).toEqual({ demoOk: true, rgMissed: 0, result: 'normal' });
    const one = [...d]; one[2] = null;
    expect(scoreColour(one, s)).toEqual({ demoOk: true, rgMissed: 1, result: 'normal' });
    const two = [...one]; two[3] = ((d[3] as number) % 9) + 1;
    expect(scoreColour(two, s)).toEqual({ demoOk: true, rgMissed: 2, result: 'possible-rg' });
    const bad = [...d]; bad[0] = null;
    expect(scoreColour(bad, s).result).toBe('unreliable');
    expect(scoreColour([null, null, null, null, null, null], s).result).toBe('unreliable');
  });
});

import { describe, expect, it } from 'vitest';
import { ContrastRun, STEP_COUNT, contrastBand, contrastOf, greyFor, normalFloor, srgbEncode, stepLabel, stepLogCS } from '../web/src/contrast';
import { seededRng } from '../web/src/staircase';

/** Drive a run: `see(logCS)` says whether the observer reads that step. */
function run(see: (logCS: number) => boolean, seed = 1) {
  const r = new ContrastRun(seededRng(seed));
  const shown: number[] = [];
  for (let t = r.next(), n = 0; t && n < 100; t = r.next(), n++) {
    shown.push(t.lineIdx);
    r.answer(see(stepLogCS(t.lineIdx)) ? t.dir : 'cantsee');
  }
  return { r, shown };
}

describe('contrast steps', () => {
  it('15 steps of 0.15 log from 100% down to under 1%', () => {
    expect(STEP_COUNT).toBe(15);
    expect(stepLogCS(0)).toBe(0);
    expect(stepLogCS(1)).toBe(0.15);
    expect(stepLogCS(10)).toBe(1.5);
    expect(stepLabel(14)).toBe('2.10');
    expect(contrastOf(0)).toBe(1);
    expect(contrastOf(2)).toBeCloseTo(0.01, 10);
  });
  it('greys are exact sRGB values: black at 100%, near white at 1%, never decreasing', () => {
    expect(greyFor(0)).toBe(0);
    expect(srgbEncode(1)).toBeCloseTo(1, 10);
    expect(srgbEncode(0.5)).toBeCloseTo(0.7354, 3);
    // 1% contrast: luminance 0.99 -> 253.9 -> 254
    expect(greyFor(2)).toBe(254);
    let prev = -1;
    for (let i = 0; i < STEP_COUNT; i++) {
      const g = greyFor(stepLogCS(i));
      expect(g).toBeGreaterThanOrEqual(prev);
      expect(g).toBeLessThan(255);
      prev = g;
    }
  });
});

describe('contrast run', () => {
  it('a perfect observer sees 2 E per step (stops at 2 right) through all 15 steps and scores 2.10', () => {
    const { r, shown } = run(() => true);
    expect(shown).toHaveLength(STEP_COUNT * 2);
    expect(shown.slice(0, 4)).toEqual([0, 0, 1, 1]);
    expect(r.result()).toEqual({ line: '2.10', logCS: 2.1, trials: STEP_COUNT * 2 });
  });
  it('stops after 2 misses in a step and scores the last passed step', () => {
    const { r, shown } = run((l) => l <= 1.2);
    expect(r.result().logCS).toBe(1.2);
    expect(r.result().line).toBe('1.20');
    // 9 passed steps x 2 + 2 misses at the next step
    expect(shown).toHaveLength(9 * 2 + 2);
    expect(shown.at(-1)).toBe(9);
  });
  it('a step with one miss then two hits still passes (up to 3 E per step)', () => {
    const r = new ContrastRun(seededRng(3));
    const t0 = r.next()!;
    r.answer('cantsee'); // miss
    const t1 = r.next()!;
    expect(t1.lineIdx).toBe(0);
    r.answer(t1.dir);
    const t2 = r.next()!;
    expect(t2.lineIdx).toBe(0);
    r.answer(t2.dir);
    expect(r.next()!.lineIdx).toBe(1);
    expect(t0.lineIdx).toBe(0);
  });
  it('failing the first step gives no result (null), not 0.00', () => {
    const { r } = run(() => false);
    expect(r.result()).toEqual({ line: null, logCS: null, trials: 2 });
  });
  it('never shows the same direction twice in a row', () => {
    const { r } = run(() => true, 5);
    const h = r.history();
    for (let i = 1; i < h.length; i++) expect(h[i].dir).not.toBe(h[i - 1].dir);
  });
  it('undo takes back the last answer and shows the same E again', () => {
    const r = new ContrastRun(seededRng(9));
    r.answer('cantsee');
    const second = r.next()!;
    r.answer('cantsee'); // 2 misses at step 0: over
    expect(r.next()).toBeNull();
    r.undo();
    expect(r.history()).toHaveLength(1);
    expect(r.next()).toEqual(second);
    r.answer(second.dir);
    r.answer(r.next()!.dir);
    expect(r.next()!.lineIdx).toBe(1);
  });
});

describe('contrast banding', () => {
  it('age-aware floors, lower for older eyes', () => {
    expect(normalFloor(30)).toBe(1.5);
    expect(normalFloor(59)).toBe(1.5);
    expect(normalFloor(60)).toBe(1.35);
    expect(normalFloor(74)).toBe(1.35);
    expect(normalFloor(80)).toBe(1.2);
    expect(normalFloor(null)).toBe(1.35);
  });
  it('normal at or above the floor, reduced below, clearly reduced two steps below', () => {
    expect(contrastBand(1.5, 40)).toBe('normal');
    expect(contrastBand(1.65, 40)).toBe('normal');
    expect(contrastBand(1.35, 40)).toBe('reduced');
    expect(contrastBand(1.2, 40)).toBe('clearly-reduced');
    expect(contrastBand(0.45, 40)).toBe('clearly-reduced');
    expect(contrastBand(1.35, 65)).toBe('normal');
    expect(contrastBand(1.2, 65)).toBe('reduced');
    expect(contrastBand(1.05, 65)).toBe('clearly-reduced');
    expect(contrastBand(1.2, 80)).toBe('normal');
  });
  it('no step passed is "unsure", never a cataract hint', () => {
    expect(contrastBand(null, 50)).toBe('unsure');
  });
});

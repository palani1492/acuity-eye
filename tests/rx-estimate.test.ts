import { describe, it, expect } from 'vitest';
import { estimateRx, estimateEye, compareEye, compareRx, sphSign, fmtSphRange, type SphEstimate } from '../web/src/rx-estimate';
import type { Person, EyeResult } from '../web/src/store';
import type { Rx } from '../web/src/rx';

const eye = (line: string | null, extra: Partial<EyeResult> = {}): EyeResult => ({
  line,
  logmar: line ? Math.log10(Number(line.split('/')[1]) / 6) : 1.1,
  trials: 6,
  ...extra,
});
type P = Pick<Person, 'duo' | 'near' | 'dial' | 'right' | 'left' | 'age'>;
const PASS = '6/12';
const sph = (p: P, e: 'right' | 'left' = 'right') => estimateEye(p, e, PASS).sph;
const range = (lo: number, hi: number | null, sign = 'unknown') => ({ kind: 'range', lo, hi, sign });
const rx = (r: number | null, l: number | null, date: string | null = null, cyl: number | null = null): Rx => ({
  right: { sph: r, cyl, axis: null, add: null },
  left: { sph: l, cyl: null, axis: null, add: null },
  pd: null,
  date,
  at: '2026-11-30T00:00:00Z',
});

describe('SPH range from uncorrected acuity (rough myopia rule)', () => {
  it.each([
    ['6/6', { kind: 'plano' }],
    ['6/9', range(0.25, 0.75)],
    ['6/12', range(0.75, 1.25)],
    ['6/18', range(1.25, 1.75)],
    ['6/24', range(1.5, 2)],
    ['6/36', range(2, 2.75)],
    ['6/60', range(2.75, null)],
  ])('%s', (line, want) => {
    // Weak eyes come with a helpful pinhole so the estimate is shown.
    const e = eye(line, line === '6/6' || line === '6/9' || line === '6/12' ? {} : { pinhole: eye('6/9') });
    expect(sph({ right: e, left: eye('6/6'), age: 30 })).toEqual(want);
  });
  it('keys on the line, not a rounded stored logMAR', () => {
    expect(sph({ right: eye('6/9', { logmar: 0.18 }), age: 30 })).toEqual(range(0.25, 0.75));
    expect(sph({ right: eye('6/18', { logmar: 0.48, pinhole: eye('6/9') }), age: 30 })).toEqual(range(1.25, 1.75));
    expect(sph({ right: eye('6/36', { logmar: 0.78, pinhole: eye('6/9') }), age: 30 })).toEqual(range(2, 2.75));
  });
  it('a line the screen could not go below ("6/9 or better") starts at plano', () => {
    expect(sph({ right: eye('6/9', { limited: true }), age: 30 })).toEqual(range(0, 0.75));
  });
  it('worse than 6/60 with a helpful pinhole: 2.75 or more', () => {
    expect(sph({ right: eye(null, { pinhole: eye('6/18') }), age: 30 })).toEqual(range(2.75, null));
  });
  it('untested eye: none', () => {
    expect(sph({ left: eye('6/6'), age: 30 })).toEqual({ kind: 'none' });
  });
});

describe('see a doctor, never a glasses number', () => {
  it('weak eye, pinhole did not help', () => {
    expect(sph({ right: eye('6/24', { pinhole: eye('6/24') }), age: 60 })).toEqual({ kind: 'doctor' });
  });
  it('no E seen and no pinhole tried', () => {
    expect(sph({ right: eye(null), age: 60 })).toEqual({ kind: 'doctor' });
  });
  it('a passing eye with no pinhole still gets an estimate', () => {
    expect(sph({ right: eye('6/12'), age: 60 }).kind).toBe('range');
  });
});

describe('sign', () => {
  it('red sharper: minus; green sharper: plus; same/none: unknown', () => {
    expect(sphSign({ duo: { right: 'red' } }, 'right')).toBe('minus');
    expect(sphSign({ duo: { right: 'green' } }, 'right')).toBe('plus');
    expect(sphSign({ duo: { right: 'same' } }, 'right')).toBe('unknown');
    expect(sphSign({}, 'right')).toBe('unknown');
  });
  it('far weak but small print fine (N6): minus', () => {
    expect(sphSign({ near: { n: 6, trials: 4 } }, 'left')).toBe('minus');
    expect(sphSign({ near: { n: 8, trials: 4 } }, 'left')).toBe('unknown');
  });
  it('hints that disagree: unknown', () => {
    expect(sphSign({ duo: { right: 'green' }, near: { n: 5, trials: 4 } }, 'right')).toBe('unknown');
  });
});

describe('CYL and ADD', () => {
  it('CYL possible only where the dial said so', () => {
    const e = estimateRx({ right: eye('6/9'), left: eye('6/9'), dial: { left: true }, age: 30 }, PASS);
    expect(e.right.cylPossible).toBe(false);
    expect(e.left.cylPossible).toBe(true);
  });
  it('ADD by age only when small print was hard', () => {
    expect(estimateRx({ right: eye('6/6'), age: 54, near: { n: 8, trials: 4 } }, PASS).add).toBe('+2.00');
    expect(estimateRx({ right: eye('6/6'), age: 54, near: { n: 6, trials: 4 } }, PASS).add).toBeNull();
    expect(estimateRx({ right: eye('6/6'), age: 54 }, PASS).add).toBeNull();
    expect(estimateRx({ right: eye('6/6'), age: 30, near: { n: 12, trials: 4 } }, PASS).add).toBeNull();
  });
});

describe('the judges sample (R 6/9, L 6/18 pinhole 6/9, N8, age 54)', () => {
  const sample: P = { right: eye('6/9'), left: eye('6/18', { pinhole: eye('6/9') }), near: { n: 8, trials: 5 }, age: 54 };
  it('ranges with sign unknown, no CYL, add +2.00', () => {
    const e = estimateRx(sample, PASS);
    expect(e.right.sph).toEqual(range(0.25, 0.75));
    expect(e.left.sph).toEqual(range(1.25, 1.75));
    expect(e.right.cylPossible || e.left.cylPossible).toBe(false);
    expect(e.add).toBe('+2.00');
  });
});

describe('old slip vs estimate', () => {
  const est = (s: SphEstimate) => ({ sph: s, cylPossible: false });
  it('inside the range: about the same; range above: stronger; below: weaker', () => {
    const r = est(range(1.25, 1.75, 'minus') as SphEstimate);
    expect(compareEye(r, rx(-1.5, null).right)).toEqual({ change: 'same' });
    expect(compareEye(r, rx(-0.75, null).right)).toEqual({ change: 'stronger' });
    expect(compareEye(r, rx(-2.5, null).right)).toEqual({ change: 'weaker' });
  });
  it('uses the spherical equivalent: -1.00 / -1.00 compares as -1.50', () => {
    expect(compareEye(est(range(1.25, 1.75, 'minus') as SphEstimate), rx(-1, null, null, -1).right)).toEqual({ change: 'same' });
  });
  it('sign unknown compares by size; opposite known signs give no line', () => {
    expect(compareEye(est(range(0.25, 0.75) as SphEstimate), rx(1.5, null).right)).toEqual({ change: 'weaker' });
    expect(compareEye(est(range(0.25, 0.75, 'minus') as SphEstimate), rx(1.5, null).right)).toBeNull();
    expect(compareEye(est(range(0.25, 0.75, 'plus') as SphEstimate), rx(-1.5, null).right)).toBeNull();
  });
  it('"or more" range: anything at or above the floor is about the same', () => {
    expect(compareEye(est(range(2.75, null) as SphEstimate), rx(-5, null).right)).toEqual({ change: 'same' });
    expect(compareEye(est(range(2.75, null) as SphEstimate), rx(-2, null).right)).toEqual({ change: 'stronger' });
  });
  it('plano today: a small slip is the same, a bigger one weaker', () => {
    expect(compareEye(est({ kind: 'plano' }), rx(-0.25, null).right)).toEqual({ change: 'same' });
    expect(compareEye(est({ kind: 'plano' }), rx(-1, null).right)).toEqual({ change: 'weaker' });
  });
  it('no line for a doctor eye, an untested eye, or a slip with no SPH', () => {
    expect(compareEye(est({ kind: 'doctor' }), rx(-1, null).right)).toBeNull();
    expect(compareEye(est({ kind: 'none' }), rx(-1, null).right)).toBeNull();
    expect(compareEye(est(range(0.25, 0.75) as SphEstimate), rx(null, null).right)).toBeNull();
  });
  it('flags a slip over a year old', () => {
    const e = estimateRx({ right: eye('6/9'), left: eye('6/9'), age: 40 }, PASS);
    expect(compareRx(e, rx(-0.5, -0.5, '2024-06-01'), new Date('2026-11-30')).slipOld).toBe(true);
    expect(compareRx(e, rx(-0.5, -0.5, '2026-06-01'), new Date('2026-11-30')).slipOld).toBe(false);
  });
});

describe('format', () => {
  it('ranges', () => {
    expect(fmtSphRange({ kind: 'range', lo: 0.25, hi: 0.75, sign: 'minus' })).toBe('-0.25 – -0.75');
    expect(fmtSphRange({ kind: 'range', lo: 1.25, hi: 1.75, sign: 'unknown' })).toBe('±1.25 – ±1.75');
    expect(fmtSphRange({ kind: 'range', lo: 0, hi: 0.75, sign: 'plus' })).toBe('0.00 – +0.75');
    expect(fmtSphRange({ kind: 'range', lo: 2.75, hi: null, sign: 'minus' }, (v) => `${v} or more`)).toBe('-2.75 or more');
  });
});

describe('compareWorn: check done with the saved glasses on', async () => {
  const { compareWorn } = await import('../web/src/rx-estimate');
  it('clear sight through the glasses: they still work', () => {
    expect(compareWorn({ sph: { kind: 'plano' }, cylPossible: false })).toEqual({ change: 'works' });
  });
  it('blur left over: stronger by about the estimate', () => {
    const by = { kind: 'range', lo: 0.75, hi: 1.25, sign: 'minus' } as const;
    expect(compareWorn({ sph: by, cylPossible: false })).toEqual({ change: 'stronger', by });
  });
  it('no line for a see-a-doctor or untested eye', () => {
    expect(compareWorn({ sph: { kind: 'doctor' }, cylPossible: false })).toBeNull();
    expect(compareWorn({ sph: { kind: 'none' }, cylPossible: false })).toBeNull();
  });
});

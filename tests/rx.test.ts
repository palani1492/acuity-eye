import { describe, it, expect } from 'vitest';
import { parseRx, toRx, fmtRxEye, rxOlderThanYear, steps, type ParsedRx } from '../web/src/rx';

const vals = (p: ParsedRx) => ({
  r: [p.right.sph?.value ?? null, p.right.cyl?.value ?? null, p.right.axis?.value ?? null, p.right.add?.value ?? null],
  l: [p.left.sph?.value ?? null, p.left.cyl?.value ?? null, p.left.axis?.value ?? null, p.left.add?.value ?? null],
});

describe('parseRx: printed slips', () => {
  it('1. table with SPH CYL AXIS and RE/LE rows', () => {
    const p = parseRx(`DR. MEHTA EYE CLINIC
Date: 14/03/2025
        SPH    CYL    AXIS
RE     -1.25  -0.50  180
LE     -1.00  -0.75  175
PD 62`);
    expect(vals(p)).toEqual({ r: [-1.25, -0.5, 180, null], l: [-1, -0.75, 175, null] });
    expect(p.pd?.value).toBe(62);
    expect(p.date?.value).toBe('2025-03-14');
  });

  it('2. inline labelled "Right Eye (OD) SPH -1.25 CYL -0.50 AXIS 180"', () => {
    const p = parseRx(`Right Eye (OD) SPH -1.25 CYL -0.50 AXIS 180
Left Eye (OS) SPH -2.00 CYL -1.00 AXIS 10`);
    expect(vals(p)).toEqual({ r: [-1.25, -0.5, 180, null], l: [-2, -1, 10, null] });
    expect(p.right.sph?.confidence).toBeGreaterThan(0.8);
  });

  it('3. OD/OS with Plano and no cylinder', () => {
    const p = parseRx(`OD   Plano   DS
OS   -0.75 DS`);
    expect(vals(p)).toEqual({ r: [0, null, null, null], l: [-0.75, null, null, null] });
  });

  it('4. unicode minus and comma decimals', () => {
    const p = parseRx(`R  −1,50  −0,75  x 90
L  −1,25  −0,50  x 85`);
    expect(vals(p)).toEqual({ r: [-1.5, -0.75, 90, null], l: [-1.25, -0.5, 85, null] });
  });

  it('5. add as a column: RE/LE rows with four numbers', () => {
    const p = parseRx(`Rx  SPH  CYL  AXIS  ADD
R/E +1.00 -0.50 90 +2.00
L/E +1.25 -0.25 80 +2.00`);
    expect(vals(p)).toEqual({ r: [1, -0.5, 90, 2], l: [1.25, -0.25, 80, 2] });
  });

  it('6. "+2.00 ADD" written after the rows applies to both eyes', () => {
    const p = parseRx(`OD  -0.50 / -0.25 x 100
OS  -0.75 / -0.50 x 80
+2.00 ADD`);
    expect(p.right.sph?.value).toBe(-0.5);
    expect(p.left.cyl?.value).toBe(-0.5);
    expect(p.right.add?.value).toBe(2);
    expect(p.left.add?.value).toBe(2);
  });

  it('7. vertical blocks with one label per line', () => {
    const p = parseRx(`RIGHT EYE
SPH: -3.50
CYL: -1.25
AXIS: 5
ADD: +1.50
LEFT EYE
SPH: -3.25
CYL: -1.00
AXIS: 170
ADD: +1.50`);
    expect(vals(p)).toEqual({ r: [-3.5, -1.25, 5, 1.5], l: [-3.25, -1, 170, 1.5] });
  });

  it('8. "PL" sphere with a cylinder, and a plano left eye', () => {
    const p = parseRx(`OD  PL / -0.50 x 180
OS  PL`);
    expect(vals(p)).toEqual({ r: [0, -0.5, 180, null], l: [0, null, null, null] });
  });

  it('9. missing CYL: a dash in the column', () => {
    const p = parseRx(`        SPH   CYL   AXIS
RE     -2.00   -     -
LE     -2.25   -     -`);
    expect(vals(p)).toEqual({ r: [-2, null, null, null], l: [-2.25, null, null, null] });
  });

  it('10. dates as "12 Jan 2024" and PD as "31/31"', () => {
    const p = parseRx(`Optical Centre
12 Jan 2024
OD -1.00 -0.50 x 180
OS -1.25 -0.25 x 175
PD: 31/31`);
    expect(p.date?.value).toBe('2024-01-12');
    expect(p.pd?.value).toBe(62);
    expect(vals(p).l).toEqual([-1.25, -0.25, 175, null]);
  });

  it('11. one line holding both eyes', () => {
    const p = parseRx('OD -1.25 -0.50 x 180   OS -1.00 -0.25 x 170');
    expect(vals(p)).toEqual({ r: [-1.25, -0.5, 180, null], l: [-1, -0.25, 170, null] });
  });

  it('12. visual acuity columns are not read as axis', () => {
    const p = parseRx(`        SPH   CYL   AXIS   VA
RE     -1.50  -0.50  180   6/6
LE     -1.25  -0.25  10    6/9`);
    expect(vals(p)).toEqual({ r: [-1.5, -0.5, 180, null], l: [-1.25, -0.25, 10, null] });
  });
});

describe('parseRx: edge cases', () => {
  it('gives all null for text with no prescription', () => {
    const p = parseRx('Thank you for visiting. Open 9am to 6pm.');
    expect(vals(p)).toEqual({ r: [null, null, null, null], l: [null, null, null, null] });
    expect(p.pd).toBeNull();
    expect(p.date).toBeNull();
  });

  it('empty text', () => {
    expect(parseRx('').pd).toBeNull();
  });

  it('only one eye present leaves the other empty', () => {
    const p = parseRx('RE -1.00 -0.50 90');
    expect(p.right.sph?.value).toBe(-1);
    expect(p.left.sph).toBeNull();
  });

  it('snaps a misread value to 0.25 with low confidence', () => {
    const p = parseRx('RE -1.30 -0.50 90');
    expect(p.right.sph?.value).toBe(-1.25);
    expect(p.right.sph!.confidence).toBeLessThan(0.5);
  });

  it('lowers confidence when the sign is missing', () => {
    const p = parseRx('RE 1.25 -0.50 90');
    expect(p.right.sph?.value).toBe(1.25);
    expect(p.right.sph!.confidence).toBeLessThan(0.7);
  });

  it('rejects out-of-range numbers', () => {
    const p = parseRx('RE -25.00 -0.50 90');
    expect(p.right.sph).toBeNull();
  });

  it('rejects an axis above 180', () => {
    const p = parseRx('Right Eye SPH -1.00 CYL -0.50 AXIS 270');
    expect(p.right.axis).toBeNull();
    expect(p.right.cyl?.value).toBe(-0.5);
  });

  it('PD out of range is dropped', () => {
    expect(parseRx('PD 12').pd).toBeNull();
    expect(parseRx('PD 64').pd?.value).toBe(64);
  });

  it('date: day-first, then month-name, and impossible dates', () => {
    expect(parseRx('Date 05-11-2024').date?.value).toBe('2024-11-05');
    expect(parseRx('Date 31/02/2024').date).toBeNull();
    expect(parseRx('Nov 5, 2024').date?.value).toBe('2024-11-05');
    expect(parseRx('2023-07-19').date?.value).toBe('2023-07-19');
  });

  it('does not read date digits as an axis', () => {
    const p = parseRx('RE -1.00 -0.50 90 Date: 12/05/2024');
    expect(p.right.axis?.value).toBe(90);
  });
});

describe('rx helpers', () => {
  it('toRx and fmtRxEye', () => {
    const rx = toRx(parseRx('OD -1.25 -0.50 x 180\nOS PL\nPD 62'), '2025-01-01T00:00:00Z');
    expect(rx.pd).toBe(62);
    expect(fmtRxEye(rx.right)).toBe('-1.25 / -0.50 x 180');
    expect(fmtRxEye(rx.left)).toBe('plano');
  });

  it('rxOlderThanYear uses the slip date', () => {
    const now = new Date('2026-11-29T00:00:00Z');
    const base = { right: { sph: -1, cyl: null, axis: null, add: null }, left: { sph: -1, cyl: null, axis: null, add: null }, pd: null, at: '' };
    expect(rxOlderThanYear({ ...base, date: '2025-11-28' }, now)).toBe(true);
    expect(rxOlderThanYear({ ...base, date: '2025-11-30' }, now)).toBe(false);
    expect(rxOlderThanYear({ ...base, date: null }, now)).toBe(false);
  });

  it('steps builds 0.25 pickers', () => {
    const s = steps(-20, 20);
    expect(s.length).toBe(161);
    expect(s[0]).toBe(-20);
    expect(s).toContain(-1.25);
    expect(steps(0.75, 3.5).length).toBe(12);
  });
});

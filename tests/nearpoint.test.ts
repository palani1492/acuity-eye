import { describe, expect, it } from 'vitest';
import { amplitudeD, faceDistanceCm, formatAdd, readingAdd, RULER_CM } from '../web/src/nearpoint';
import { focalFromFov, IPD_MM } from '../web/src/camdist';

describe('near point maths', () => {
  it('amplitude = 100 / near point cm', () => {
    expect(amplitudeD(10)).toBe(10);
    expect(amplitudeD(25)).toBe(4);
    expect(amplitudeD(50)).toBe(2);
  });
  it('reading add = 2.5 - amplitude/2, rounded to 0.25, clamped to +1.00..+3.00', () => {
    expect(readingAdd(40)).toBe(1.25); // 2.5 D amplitude
    expect(readingAdd(50)).toBe(1.5); // 2 D
    expect(readingAdd(100)).toBe(2); // 1 D
    expect(readingAdd(33)).toBe(1); // 3.03 D -> 0.98 -> 1.00
    expect(readingAdd(1000)).toBe(2.5); // 0.1 D -> 2.45 -> 2.50
  });
  it('never above +2.50 (the 40 cm demand), and none when the eyes focus near enough', () => {
    expect(readingAdd(10000)).toBe(2.5); // amplitude ~0 -> raw 2.5
    expect(readingAdd(25)).toBeNull(); // 4 D -> 0.5
    expect(readingAdd(20)).toBeNull();
    expect(readingAdd(10)).toBeNull();
    expect(readingAdd(0)).toBeNull();
    expect(readingAdd(-5)).toBeNull();
  });
  it('every ruler answer gives either no add or one inside +1.00..+3.00 in 0.25 steps', () => {
    for (const cm of RULER_CM) {
      const a = readingAdd(cm);
      if (a !== null) {
        expect(a).toBeGreaterThanOrEqual(1);
        expect(a).toBeLessThanOrEqual(3);
        expect((a * 4) % 1).toBe(0);
      }
    }
  });
  it('formats with a sign and two decimals', () => {
    expect(formatAdd(1)).toBe('+1.00');
    expect(formatAdd(2.25)).toBe('+2.25');
  });
});

describe('face distance for the near point', () => {
  const frame = 1280;
  const f = focalFromFov(frame);
  const ipdFor = (cm: number) => (IPD_MM * f) / (cm * 10);
  it('converts the median eye gap to cm', () => {
    const r = [30, 31, 29].map((c) => ({ ipdPx: ipdFor(c), frameLongPx: frame }));
    expect(faceDistanceCm(r, null)).toBe(30);
  });
  it('uses the saved focal calibration when there is one', () => {
    const rel = (f * 2) / frame; // a camera twice as "long": same gap means twice as far
    expect(faceDistanceCm([{ ipdPx: ipdFor(20), frameLongPx: frame }], rel)).toBe(40);
  });
  it('no readings, or a distance outside 8-100 cm, gives null', () => {
    expect(faceDistanceCm([], null)).toBeNull();
    expect(faceDistanceCm([{ ipdPx: ipdFor(3), frameLongPx: frame }], null)).toBeNull();
    expect(faceDistanceCm([{ ipdPx: ipdFor(150), frameLongPx: frame }], null)).toBeNull();
    expect(faceDistanceCm([{ ipdPx: 0, frameLongPx: frame }], null)).toBeNull();
  });
});

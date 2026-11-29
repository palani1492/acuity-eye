import { describe, it, expect } from 'vitest';
import { snellenFeet, snellenLogmar, acuityAlt, letterHeightMm,LINES, lineByName, logmarToSnellen, mmToPx, nearEquivalent, pxPerMmFromCard, CARD_WIDTH_MM } from '../web/src/optics';

describe('optics', () => {
  it('tumbling E height matches the WHO geometry at 3 m', () => {
    // 5 arcmin at 3 m = 4.36 mm (6/6); 6/9 = 6.54 mm; 6/12 = 8.73 mm.
    expect(letterHeightMm(0, 3000)).toBeCloseTo(4.36, 2);
    expect(letterHeightMm(Math.log10(1.5), 3000)).toBeCloseTo(6.54, 2);
    expect(letterHeightMm(Math.log10(2), 3000)).toBeCloseTo(8.73, 2);
    expect(letterHeightMm(1, 3000)).toBeCloseTo(43.6, 1); // 6/60
  });

  it('size scales linearly with distance', () => {
    expect(letterHeightMm(0.3, 2000) / letterHeightMm(0.3, 3000)).toBeCloseTo(2 / 3, 5);
  });

  it('lines are the Indian Snellen lines, largest first, and include every referral cut-off', () => {
    expect(LINES.map((l) => l.name)).toEqual(['6/60', '6/36', '6/24', '6/18', '6/12', '6/9', '6/6']);
    for (let i = 1; i < LINES.length; i++) expect(LINES[i].logmar).toBeLessThan(LINES[i - 1].logmar);
    expect(lineByName('6/12').logmar).toBeCloseTo(0.301, 3);
    expect(lineByName('6/18').logmar).toBeCloseTo(0.477, 3);
  });

  it('logMAR to Snellen picks the nearest line', () => {
    expect(logmarToSnellen(0)).toBe('6/6');
    expect(logmarToSnellen(0.31)).toBe('6/12');
    expect(logmarToSnellen(1)).toBe('6/60');
  });

  it('card calibration gives px per mm', () => {
    expect(CARD_WIDTH_MM).toBeCloseTo(85.6, 1); // ISO/IEC 7810 ID-1 (bank, Aadhaar PVC card)
    expect(pxPerMmFromCard(856)).toBeCloseTo(10, 5);
    expect(mmToPx(4.36, 10)).toBeCloseTo(43.6, 5);
  });

  it('6/x converts to 20/x and logMAR', () => {
    expect(snellenFeet('6/6')).toBe('20/20');
    expect(snellenFeet('6/9')).toBe('20/30');
    expect(snellenFeet('6/12')).toBe('20/40');
    expect(snellenFeet('6/18')).toBe('20/60');
    expect(snellenFeet('6/60')).toBe('20/200');
    expect(snellenLogmar('6/6')).toBe('0.00');
    expect(snellenLogmar('6/18')).toBe('0.48');
    expect(snellenLogmar('6/60')).toBe('1.00');
    expect(acuityAlt('6/18')).toBe('20/60 · logMAR 0.48');
  });

  it('near N-equivalent at 40 cm is monotonic and N6 sits near 0.26 logMAR', () => {
    const n6 = nearEquivalent(6);
    expect(n6.logmar).toBeCloseTo(0.26, 1);
    expect(nearEquivalent(8).logmar).toBeGreaterThan(n6.logmar);
  });
});

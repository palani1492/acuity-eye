import { describe, expect, it } from 'vitest';
import { BAND, IPD_MM, distanceMm, focalFromCalibration, focalFromFov, focalFromRel, focalToRel, guideState, median } from '../web/src/camdist';

describe('camera distance maths', () => {
  it('focal from a 65 degree field of view', () => {
    expect(focalFromFov(1280, 65)).toBeCloseTo(1004.6, 0);
    expect(focalFromFov(640, 90)).toBeCloseTo(320, 5);
  });
  it('distance = IPD * focal / ipd_px', () => {
    const f = focalFromFov(1280);
    const ipdPx = (IPD_MM * f) / 3000;
    expect(distanceMm(ipdPx, f)).toBeCloseTo(3000, 5);
    expect(distanceMm(ipdPx * 2, f)).toBeCloseTo(1500, 5);
  });
  it('no eye gap or focal gives NaN', () => {
    expect(distanceMm(0, 1000)).toBeNaN();
    expect(distanceMm(10, 0)).toBeNaN();
    expect(focalFromCalibration(0, 3000)).toBeNaN();
  });
  it('calibration inverts distance', () => {
    const f = focalFromCalibration(21, 3000);
    expect(distanceMm(21, f)).toBeCloseTo(3000, 5);
    expect(distanceMm(42, f)).toBeCloseTo(1500, 5);
  });
  it('focal as a fraction of the frame is resolution free', () => {
    const rel = focalToRel(1005, 1280);
    expect(focalFromRel(rel, 640)).toBeCloseTo(502.5, 5);
  });
  it('band is plus or minus 15 percent', () => {
    expect(BAND).toBe(0.15);
    expect(guideState(3000, 3000)).toBe('stop');
    expect(guideState(3440, 3000)).toBe('stop');
    expect(guideState(2560, 3000)).toBe('stop');
    expect(guideState(3460, 3000)).toBe('closer');
    expect(guideState(2540, 3000)).toBe('back');
    expect(guideState(1710, 2000)).toBe('stop');
    expect(guideState(1690, 2000)).toBe('back');
  });
  it('median', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNaN();
  });
});

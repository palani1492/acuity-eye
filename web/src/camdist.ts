/**
 * Camera distance guide: pure maths. Pinhole model, distance = IPD_mm * focal_px / ipd_px.
 * A guide only. It never feeds scoring.
 */

/** Adult inter-pupillary distance, mm (population mean, about 63). Children's is smaller, so a child reads as farther away. */
export const IPD_MM = 63;
/** Assumed horizontal field of view of a phone front camera, degrees. */
export const DEFAULT_FOV_DEG = 65;
/** "Stop" band, as a fraction of the chosen distance. */
export const BAND = 0.15;

export type GuideState = 'closer' | 'stop' | 'back';

/** Focal length in pixels from the frame's long side (px) and the field of view along it (degrees). */
export function focalFromFov(frameLongPx: number, fovDeg = DEFAULT_FOV_DEG): number {
  return frameLongPx / 2 / Math.tan((fovDeg * Math.PI) / 360);
}

/** Distance in mm from the eye gap seen in the frame. NaN when no eye gap. */
export function distanceMm(ipdPx: number, focalPx: number, ipdMm = IPD_MM): number {
  return ipdPx > 0 && focalPx > 0 ? (ipdMm * focalPx) / ipdPx : NaN;
}

/** Focal length in pixels from one reading taken at a known distance. NaN when no eye gap. */
export function focalFromCalibration(ipdPx: number, knownDistanceMm: number, ipdMm = IPD_MM): number {
  return ipdPx > 0 && knownDistanceMm > 0 ? (ipdPx * knownDistanceMm) / ipdMm : NaN;
}

/** Focal length as a fraction of the frame's long side, so it holds at any camera resolution. */
export const focalToRel = (focalPx: number, frameLongPx: number) => focalPx / frameLongPx;
export const focalFromRel = (rel: number, frameLongPx: number) => rel * frameLongPx;

/** Too far: "closer". Within the band: "stop". Too near the phone: "back" (step back). */
export function guideState(estMm: number, targetMm: number, band = BAND): GuideState {
  if (estMm > targetMm * (1 + band)) return 'closer';
  if (estMm < targetMm * (1 - band)) return 'back';
  return 'stop';
}

export function median(xs: number[]): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

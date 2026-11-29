/**
 * Near-point finder (preview, optional). The person brings the phone closer until small print just blurs; the
 * distance then is their near point. Accommodation (dioptres) = 100 / near point in cm. A hint only: it never
 * changes the traffic light, and it is not part of the share link.
 *
 * Reading-add rule: the "half the amplitude in reserve" rule used in optometry texts (Donders / Hofstetter lineage:
 * comfortable reading uses about half of the available accommodation). At a 40 cm working distance the demand is
 * 2.5 D, so add = 2.5 - amplitude / 2. Rounded to 0.25 D and kept inside +1.00..+3.00. Below about +0.75 no add is
 * suggested: a near point of 25 cm or closer needs no reading glasses at 40 cm. A starting point to try, never a
 * prescription.
 *
 * Camera: face distance from the eye gap (see camdist.ts), good at 15-50 cm where the face is large. The eyes
 * converge when reading up close, so the gap is a few percent smaller than the 63 mm distance value and the estimate
 * reads a little far; the ruler fallback has no such bias.
 */
import { DEFAULT_FOV_DEG, distanceMm, focalFromFov, focalFromRel, median } from './camdist';
import { loadFaceSource, type FaceReading, type FaceSource } from './facedetect';
import { getCamFocalRel } from './store';

/** Buttons of the ruler fallback. 50 means "50 cm or more". */
export const RULER_CM = [10, 15, 20, 25, 30, 40, 50] as const;
/** Camera readings outside this band are not trusted (the face is too close or far for the model). */
export const NEAR_MIN_CM = 8;
export const NEAR_MAX_CM = 100;
/** Reading distance the add is worked out for. */
export const WORK_CM = 40;

/** Accommodation amplitude in dioptres from a near point in cm. */
export const amplitudeD = (nearCm: number) => 100 / nearCm;

/** Suggested reading add in dioptres (rounded to 0.25, +1.00..+3.00), or null when none is needed. */
export function readingAdd(nearCm: number): number | null {
  if (!(nearCm > 0)) return null;
  const raw = 100 / WORK_CM - amplitudeD(nearCm) / 2;
  if (raw < 0.75) return null;
  return Math.min(3, Math.max(1, Math.round(raw * 4) / 4));
}

export const formatAdd = (d: number) => `+${d.toFixed(2)}`;

/** Near point in cm from recent face readings (median eye gap), or null when out of the trusted band. */
export function faceDistanceCm(readings: FaceReading[], focalRel: number | null = getCamFocalRel()): number | null {
  if (!readings.length) return null;
  const frameLongPx = readings[readings.length - 1].frameLongPx;
  const focal = focalRel ? focalFromRel(focalRel, frameLongPx) : focalFromFov(frameLongPx, DEFAULT_FOV_DEG);
  const cm = distanceMm(median(readings.map((r) => r.ipdPx)), focal) / 10;
  return Number.isFinite(cm) && cm >= NEAR_MIN_CM && cm <= NEAR_MAX_CM ? Math.round(cm) : null;
}

export interface NearCam {
  /** Median distance over the last moments, cm, or null (no face / out of range). */
  distanceCm(): number | null;
  hasFace(): boolean;
  stop(): void;
}

/** Start the front camera on `video` and track the face. Rejects when the camera or model is unavailable. */
export async function openNearCam(video: HTMLVideoElement): Promise<NearCam> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera api');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } });
  let source: FaceSource | null = null;
  let timer = 0;
  let stopped = false;
  const recent: { at: number; r: FaceReading }[] = [];
  const stop = () => {
    stopped = true;
    clearTimeout(timer);
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
    try {
      source?.close();
    } catch {
      /* already closed */
    }
    source = null;
  };
  try {
    video.srcObject = stream;
    await video.play().catch(() => {});
    source = await loadFaceSource();
  } catch (e) {
    stop();
    throw e;
  }
  const tick = () => {
    if (stopped || !source) return;
    let r: FaceReading | null = null;
    try {
      if (video.readyState >= 2 || window.__acuityFakeFace !== undefined) r = source.read(video);
    } catch {
      r = null;
    }
    const now = performance.now();
    if (r) recent.push({ at: now, r });
    while (recent.length && now - recent[0].at > 1000) recent.shift();
    timer = window.setTimeout(tick, 100);
  };
  tick();
  const fresh = () => recent.filter((x) => performance.now() - x.at <= 800).map((x) => x.r);
  return { distanceCm: () => faceDistanceCm(fresh()), hasFace: () => fresh().length > 0, stop };
}

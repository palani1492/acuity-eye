/**
 * Face detector wrapper for the camera distance guide (preview). MediaPipe Tasks Vision is loaded only when
 * this is called. The wasm and the blaze_face_short_range model are served from this site (/mediapipe/), so
 * there is no CDN call. Frames stay in the page: nothing is uploaded.
 *
 * Test hook: if `window.__acuityFakeFace` is set, no model is loaded and its `ipdPx` (eye gap in video pixels,
 * 0 or missing = no face) is returned on each read.
 */
export interface FaceReading {
  /** Distance between the two eye keypoints, in source video pixels. */
  ipdPx: number;
  /** Long side of the video frame, px. */
  frameLongPx: number;
}
export interface FaceSource {
  read(video: HTMLVideoElement): FaceReading | null;
  close(): void;
}

declare global {
  interface Window {
    __acuityFakeFace?: { ipdPx?: number } | null;
  }
}

const BASE = '/mediapipe';

export async function loadFaceSource(): Promise<FaceSource> {
  if (window.__acuityFakeFace !== undefined) {
    return {
      read(video) {
        const px = window.__acuityFakeFace?.ipdPx ?? 0;
        return px > 0 ? { ipdPx: px, frameLongPx: Math.max(video.videoWidth, video.videoHeight) } : null;
      },
      close() {},
    };
  }
  const { FaceDetector, FilesetResolver } = await import('@mediapipe/tasks-vision');
  const fileset = await FilesetResolver.forVisionTasks(`${BASE}/wasm`);
  const make = (delegate: 'GPU' | 'CPU') =>
    FaceDetector.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: `${BASE}/blaze_face_short_range.tflite`, delegate },
      runningMode: 'VIDEO',
      minDetectionConfidence: 0.4,
    });
  let det;
  try {
    det = await make('GPU');
  } catch {
    det = await make('CPU');
  }
  const crop = document.createElement('canvas');
  let lastTs = 0;

  /** Eye gap in the pixels of `src`, or null. Keypoints 0 and 1 are the two eyes (normalised to src). */
  const gap = (src: CanvasImageSource | HTMLVideoElement, w: number, h: number, ts: number): number | null => {
    const d = det.detectForVideo(src as HTMLVideoElement, ts).detections[0];
    const k = d?.keypoints;
    if (!k || k.length < 2) return null;
    return Math.hypot((k[0].x - k[1].x) * w, (k[0].y - k[1].y) * h);
  };

  return {
    read(video) {
      const w = video.videoWidth;
      const h = video.videoHeight;
      if (!w || !h) return null;
      const ts = Math.max(performance.now(), lastTs + 1);
      lastTs = ts + 1;
      // The short-range model sees the frame at about 128 px, so a face 3 m away is a few pixels. Look at a
      // centred square first (the person stands in front of the phone), then the whole frame for close faces.
      const side = Math.round(Math.min(w, h) * 0.5);
      crop.width = side;
      crop.height = side;
      crop.getContext('2d')!.drawImage(video, (w - side) / 2, (h - side) / 2, side, side, 0, 0, side, side);
      let ipdPx = gap(crop, side, side, ts);
      if (ipdPx === null) ipdPx = gap(video, w, h, ts + 1);
      return ipdPx === null || ipdPx <= 0 ? null : { ipdPx, frameLongPx: Math.max(w, h) };
    },
    close() {
      det.close();
    },
  };
}

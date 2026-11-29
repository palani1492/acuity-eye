import { h } from './ui';
import type { CopyKey } from './i18n';
import { loadFaceSource, type FaceReading, type FaceSource } from './facedetect';
import { DEFAULT_FOV_DEG, IPD_MM, distanceMm, focalFromCalibration, focalFromFov, focalFromRel, focalToRel, guideState, median } from './camdist';
import { buzz } from './haptics';
import { getCamFocalRel, setCamFocalRel } from './store';

type Tx = (key: CopyKey, vars?: Record<string, string | number>) => string;

/**
 * Camera distance guide (PREVIEW). Fills `host` with a live "Come closer / Step back / Stop" panel and returns
 * a stop function that releases the camera. A guide only: it never changes scoring or blocks the test.
 */
export function openDistGuard(host: HTMLElement, targetMm: number, tx: Tx, onClose: () => void): () => void {
  let stream: MediaStream | null = null;
  let source: FaceSource | null = null;
  let timer = 0;
  let stopped = false;
  const recent: FaceReading[] = [];

  const big = h('p', { class: 'cam-big', role: 'status', 'aria-live': 'polite', 'data-testid': 'cam-big' }, tx('cam.starting'));
  const est = h('p', { class: 'cam-est', 'data-testid': 'cam-est' });
  const note = h('p', { class: 'hint', 'data-testid': 'cam-note' }, tx('cam.preview'));
  const video = h('video', { playsinline: true, autoplay: true, class: 'cam-video', 'aria-hidden': 'true' });
  video.muted = true;
  const calibrate = h(
    'button',
    { class: 'link', 'data-testid': 'cam-calibrate', disabled: true, onclick: () => doCalibrate() },
    tx('cam.calibrate', { m: (targetMm / 1000).toFixed(0) }),
  );
  const done = h('button', { class: 'link', 'data-testid': 'cam-done', onclick: () => stop(true) }, tx('cam.done'));
  host.replaceChildren(h('div', { class: 'cam-panel', 'data-testid': 'cam-panel' }, big, est, note, calibrate, done, video));

  function stop(close: boolean) {
    stopped = true;
    clearTimeout(timer);
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
    try {
      source?.close();
    } catch {
      /* already closed */
    }
    source = null;
    if (close) {
      host.replaceChildren();
      onClose();
    }
  }

  /** Calm fallback: say so, release the camera, and let the normal flow carry on. */
  function fail(key: CopyKey) {
    stop(false);
    big.textContent = tx(key);
    big.dataset.state = 'off';
    est.textContent = '';
    calibrate.remove();
  }

  const focalFor = (frameLongPx: number) => {
    const rel = getCamFocalRel();
    return rel ? focalFromRel(rel, frameLongPx) : focalFromFov(frameLongPx, DEFAULT_FOV_DEG);
  };

  function doCalibrate() {
    const r = recent.slice(-5);
    if (r.length < 3) return;
    const ipdPx = median(r.map((x) => x.ipdPx));
    const frameLongPx = r[r.length - 1].frameLongPx;
    const f = focalFromCalibration(ipdPx, targetMm, IPD_MM);
    if (!(f > 0)) return;
    setCamFocalRel(focalToRel(f, frameLongPx));
    note.textContent = tx('cam.saved');
    note.dataset.saved = '1';
    recent.length = 0;
  }

  function tick() {
    if (stopped || !source) return;
    let reading: FaceReading | null = null;
    try {
      if (video.readyState >= 2 || window.__acuityFakeFace !== undefined) reading = source.read(video);
    } catch {
      reading = null;
    }
    if (!reading) {
      recent.length = 0;
      big.textContent = tx('cam.noface');
      big.dataset.state = 'noface';
      est.textContent = '';
      calibrate.disabled = true;
    } else {
      recent.push(reading);
      if (recent.length > 8) recent.shift();
      const ipd = median(recent.map((x) => x.ipdPx));
      const m = distanceMm(ipd, focalFor(reading.frameLongPx));
      const state = guideState(m, targetMm);
      const metres = (m / 1000).toFixed(1);
      if (big.dataset.state !== state && (state === 'closer' || state === 'back')) buzz('distance'); // only when the alert first appears
      big.dataset.state = state;
      big.textContent = state === 'closer' ? tx('cam.closer') : state === 'back' ? tx('cam.back') : tx('cam.stop', { m: metres });
      est.textContent = tx('cam.est', { m: metres });
      calibrate.disabled = recent.length < 3;
    }
    timer = window.setTimeout(tick, 150);
  }

  void (async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera api');
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } });
    } catch {
      if (!stopped) fail('cam.denied');
      return;
    }
    if (stopped) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    try {
      video.srcObject = stream;
      await video.play().catch(() => {});
      source = await loadFaceSource();
    } catch {
      if (!stopped) fail('cam.failed');
      return;
    }
    if (stopped) {
      source.close();
      source = null;
      return;
    }
    big.textContent = tx('cam.noface');
    tick();
  })();

  return () => stop(false);
}

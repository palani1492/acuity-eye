/**
 * Optional neural speech detector (Silero VAD), OFF by default. Turned on by `?vad=silero` or the "Experimental"
 * setting. It decides when a phrase started and ended, and hands back only the speech (silence trimmed) as a 16 kHz
 * WAV for /api/stt. Everything is self-hosted from our own origin (web/public/vad/, copied at build) and loaded
 * lazily: with the flag off nothing here is fetched. Any failure silently falls back to the RMS detector in listen.ts.
 *
 * This file is light on purpose (no onnx imports): the heavy part lives in ./vad-engine and is imported on demand.
 */
import { getSettings } from './store';

/** Where the build copies the model, worklet and onnxruntime wasm (vite.config.ts, plugin "acuity-vad-assets"). */
export const VAD_BASE = '/vad/';
export const VAD_RATE = 16000;

export interface VadCallbacks {
  onRealStart: () => void;
  onEnd: (pcm: Float32Array) => void;
  onMisfire: () => void;
}
export interface SpeechDetector {
  /** Begin listening on the page's mic stream. */
  start(): Promise<void>;
  destroy(): Promise<void>;
}
export interface VadOptions {
  /** Silence after speech that ends a phrase (ms). */
  redemptionMs: number;
  /** Voiced time that counts as speech (ms). */
  minSpeechMs: number;
}
export type DetectorFactory = (cb: VadCallbacks, opts: VadOptions) => Promise<SpeechDetector>;

/** Is the experimental detector asked for? Query flag wins; otherwise the saved setting. Default false. */
export function vadRequested(search: string, setting: boolean | undefined): boolean {
  const q = new URLSearchParams(search).get('vad');
  if (q !== null) return q === 'silero';
  return !!setting;
}

/** 16-bit mono PCM WAV of 16 kHz float samples (the server accepts audio/wav). */
export function pcmToWav(pcm: Float32Array, rate = VAD_RATE): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(44 + pcm.length * 2);
  const v = new DataView(out.buffer);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + pcm.length * 2, true);
  str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, pcm[i])) * 32767), true);
  return out;
}

export type VadStatus = 'off' | 'idle' | 'loading' | 'ready' | 'failed';

/**
 * Chooses between the neural detector and the RMS floor. `ready` is true only once the detector loaded and started;
 * until then (or after any failure) callers use the RMS path. A failure is logged once and is final for the page.
 */
export class VadGate {
  status: VadStatus;
  private det: SpeechDetector | null = null;
  private handler: VadCallbacks | null = null;
  private loading: Promise<void> | null = null;

  constructor(
    private requested: boolean,
    private factory: DetectorFactory,
    private log: (msg: string, err?: unknown) => void = (m, e) => console.warn(m, e),
  ) {
    this.status = requested ? 'idle' : 'off';
  }

  private get failed(): boolean {
    return this.status === 'failed';
  }

  get ready(): boolean {
    return this.status === 'ready';
  }

  /** Start loading (once). Safe to call every phrase; resolves when loaded or failed, never rejects. */
  ensure(opts: VadOptions): Promise<void> {
    if (!this.requested || this.status === 'failed') return Promise.resolve();
    this.loading ??= this.load(opts);
    return this.loading;
  }

  private async load(opts: VadOptions) {
    this.status = 'loading';
    try {
      const det = await this.factory(
        {
          onRealStart: () => this.safe((h) => h.onRealStart()),
          onEnd: (pcm) => this.safe((h) => h.onEnd(pcm)),
          onMisfire: () => this.safe((h) => h.onMisfire()),
        },
        opts,
      );
      await det.start();
      if (this.failed) return void det.destroy().catch(() => {});
      this.det = det;
      this.status = 'ready';
    } catch (e) {
      this.fail('speech detector unavailable, using the volume detector', e);
    }
  }

  /** Give up on the neural detector for this page. Logs once. */
  fail(msg: string, err?: unknown) {
    if (this.status === 'failed') return;
    this.status = 'failed';
    this.handler = null;
    this.log(`[vad] ${msg}`, err);
    const d = this.det;
    this.det = null;
    void d?.destroy().catch(() => {});
  }

  /** Route detector events to one phrase. Returns a detach function. */
  attach(h: VadCallbacks): () => void {
    this.handler = h;
    return () => {
      if (this.handler === h) this.handler = null;
    };
  }

  private safe(fn: (h: VadCallbacks) => void) {
    const h = this.handler;
    if (!h) return;
    try {
      fn(h);
    } catch (e) {
      this.fail('speech detector callback failed, using the volume detector', e);
    }
  }
}

let shared: VadGate | null = null;
/** The page's gate. Created on first use; the heavy module is only imported when the flag is on. */
export function pageVad(): VadGate {
  shared ??= new VadGate(
    typeof location !== 'undefined' && vadRequested(location.search, getSettings().vad),
    async (cb, o) => (await import('./vad-engine')).createEngine(cb, o),
  );
  return shared;
}

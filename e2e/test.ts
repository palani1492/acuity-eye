import { test as base, type BrowserContext } from '@playwright/test';

export * from '@playwright/test';

/**
 * Hard silence for every browser in every spec. Chromium runs with --mute-audio and a fake mic (playwright.config.ts);
 * WebKit (the "iphone" project) has neither, and a WebKit run once clicked out loud on the owner's Mac. This runs
 * before the app and before any spec's own init scripts:
 * - Media (all browsers): every element is forced muted at volume 0, and play() is refused like an autoplay block.
 * - Speech (all browsers): speak() makes no sound and "ends" at once; cancel/pause/resume do nothing.
 * - WebKit only: AudioContext is a no-op stub (no beep, no chime, no audio device opened); getUserMedia is refused and
 *   SpeechRecognition is an inert stand-in, so the real Mac mic and speech service are never touched.
 *   (Chromium keeps its real, muted Web Audio and fake mic: the voice-detector specs need them.)
 * Specs may still override play()/speak()/the recogniser for their own checks; elements stay muted.
 */
export function hush(o: { webkit: boolean }): void {
  const w = window as unknown as Record<string, unknown>;
  const param = (): Record<string, unknown> => {
    const p: Record<string, unknown> = { value: 0, defaultValue: 0, minValue: -3.4e38, maxValue: 3.4e38 };
    for (const k of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'setValueCurveAtTime', 'cancelScheduledValues', 'cancelAndHoldAtTime'])
      p[k] = () => p;
    return p;
  };
  const node = (extra: Record<string, unknown> = {}): Record<string, unknown> => {
    const n: Record<string, unknown> = {
      connect: (d: unknown) => d,
      disconnect: () => undefined,
      start: () => undefined,
      stop: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      numberOfInputs: 1,
      numberOfOutputs: 1,
      channelCount: 1,
      ...extra,
    };
    return n;
  };
  const t0 = performance.now();
  class SilentAudioContext {
    state = 'running';
    sampleRate = 48000;
    baseLatency = 0;
    destination = node({ maxChannelCount: 2 });
    listener = {};
    audioWorklet = { addModule: () => Promise.resolve() };
    onstatechange: unknown = null;
    get currentTime() {
      return (performance.now() - t0) / 1000;
    }
    resume() {
      return Promise.resolve();
    }
    suspend() {
      return Promise.resolve();
    }
    close() {
      this.state = 'closed';
      return Promise.resolve();
    }
    addEventListener() {}
    removeEventListener() {}
    createGain() {
      return node({ gain: param() });
    }
    createOscillator() {
      return node({ frequency: param(), detune: param(), type: 'sine', onended: null });
    }
    createBiquadFilter() {
      return node({ frequency: param(), Q: param(), gain: param(), detune: param(), type: 'lowpass' });
    }
    createBufferSource() {
      return node({ buffer: null, playbackRate: param(), loop: false, onended: null });
    }
    createAnalyser() {
      return node({
        fftSize: 2048,
        get frequencyBinCount() {
          return (this as { fftSize: number }).fftSize / 2;
        },
        smoothingTimeConstant: 0.8,
        getFloatTimeDomainData: () => undefined,
        getByteTimeDomainData: (a: Uint8Array) => a.fill(128),
        getFloatFrequencyData: () => undefined,
        getByteFrequencyData: () => undefined,
      });
    }
    createMediaStreamSource() {
      return node();
    }
    createMediaElementSource() {
      return node();
    }
    createScriptProcessor() {
      return node({ onaudioprocess: null });
    }
    createBuffer(ch: number, len: number, rate: number) {
      return { numberOfChannels: ch, length: len, sampleRate: rate, duration: len / rate, getChannelData: () => new Float32Array(len) };
    }
    decodeAudioData() {
      return Promise.reject(new DOMException('no audio in tests', 'EncodingError'));
    }
  }
  if (o.webkit) {
    w.AudioContext = SilentAudioContext;
    w.webkitAudioContext = SilentAudioContext;
    w.OfflineAudioContext = undefined;
    w.AudioWorkletNode = class {
      port = { postMessage: () => undefined, onmessage: null };
      connect(d: unknown) {
        return d;
      }
      disconnect() {}
    };
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no mic in tests', 'NotAllowedError'));
    // Hears nothing and stays open until stopped, like a quiet room. e2e/fake-rec.ts replaces it where a spec talks.
    class SilentRecognition {
      lang = '';
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: unknown = null;
      onend: (() => void) | null = null;
      onerror: unknown = null;
      onstart: unknown = null;
      onspeechstart: unknown = null;
      start() {}
      stop() {
        setTimeout(() => this.onend?.(), 0);
      }
      abort() {
        setTimeout(() => this.onend?.(), 0);
      }
      addEventListener() {}
      removeEventListener() {}
    }
    w.SpeechRecognition = SilentRecognition;
    w.webkitSpeechRecognition = SilentRecognition;
  }

  const P = HTMLMediaElement.prototype;
  const mutedSet = Object.getOwnPropertyDescriptor(P, 'muted')?.set;
  const volumeSet = Object.getOwnPropertyDescriptor(P, 'volume')?.set;
  const quiet = (el: HTMLMediaElement) => {
    try {
      mutedSet?.call(el, true);
      volumeSet?.call(el, 0);
    } catch {
      /* ignore */
    }
  };
  Object.defineProperty(P, 'muted', { configurable: true, get: () => true, set(this: HTMLMediaElement) { quiet(this); } });
  Object.defineProperty(P, 'volume', { configurable: true, get: () => 0, set(this: HTMLMediaElement) { quiet(this); } });
  P.play = function (this: HTMLMediaElement) {
    quiet(this);
    return Promise.reject(new DOMException('muted in tests', 'NotAllowedError'));
  };

  if (window.speechSynthesis) {
    const s = window.speechSynthesis;
    s.speak = (u: SpeechSynthesisUtterance) => {
      setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 10);
    };
    s.cancel = () => undefined;
    s.pause = () => undefined;
    s.resume = () => undefined;
  }
}

/** Every spec imports `test` from here, so the hush runs in every page of every context, with no opt-in. */
export const test = base.extend<{ hushed: void }>({
  hushed: [
    async ({ context, browserName }: { context: BrowserContext; browserName: string }, use: () => Promise<void>) => {
      await context.addInitScript(hush, { webkit: browserName === 'webkit' });
      await use();
    },
    { auto: true },
  ],
});

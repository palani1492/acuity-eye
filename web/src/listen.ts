import { langInfo, type Lang } from './langs';
import { canUseMic, micRms, micStream, openMic, recorderMime } from './mic';
import { reportLiveMode } from './voice-status';
import { pageVad, pcmToWav, type VadGate } from './vad';

export type ListenState = 'listening' | 'hearing' | 'thinking' | 'idle' | 'error';
type OnText = (text: string, alternatives: string[], detectedLang?: string | null) => void;
type OnState = (state: ListenState, detail?: string) => void;

export interface ListenerOpts {
  serverStt: boolean;
  /** Use server speech recognition (Sarvam) over the browser's when both exist. Default true: Sarvam is far better for Indian languages. */
  preferServer?: boolean;
  /** Let the server detect the spoken language (emergency description). Commands keep the chosen language. */
  autoLang?: boolean;
  onState?: OnState;
  /** Mic level 0..1 while listening (server mode only). */
  onLevel?: (level: number) => void;
  /** Partial text while the person is still speaking (browser mode only). */
  onInterim?: (text: string) => void;
  /** Longest wait for speech before a clip is thrown away and a new one started (ms). */
  maxWaitMs?: number;
  /** Silence after speech that ends a phrase (ms). */
  endSilenceMs?: number;
  /** Voiced time that counts as speech (server mode). One-syllable answers ("up") need less than a sentence. */
  minSpeechMs?: number;
  /** Neural detector only: the trimmed speech of each phrase (16 kHz mono), e.g. for the own-voice matcher. */
  onSegment?: (pcm: Float32Array) => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecognition = any;

function recognitionCtor(): (new () => AnyRecognition) | undefined {
  if (typeof window === 'undefined') return undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as any;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/**
 * Hands-free listener. With a server key it records phrases from one shared mic stream, cuts them with a
 * noise-adaptive voice detector and sends each to /api/stt (Sarvam). Without a key it uses the browser's
 * Web Speech API. pause() / resume() stop it while the app is speaking, so it never hears itself.
 */
export class Listener {
  mode: 'browser' | 'server' | 'none';
  private active = false;
  private paused = false;
  private rec: AnyRecognition | null = null;
  private onText: OnText = () => {};
  private serverStop: (() => void) | null = null;
  private loop = 0;
  private hardErrors = 0; // browser recogniser failing in a row (offline, no mic device)
  private netFails = 0; // /api/stt calls failing in a row (offline, timeout)

  constructor(
    private lang: Lang,
    private opts: ListenerOpts = { serverStt: false },
  ) {
    const server = opts.serverStt && canUseMic();
    const browser = !!recognitionCtor();
    const preferServer = opts.preferServer ?? true;
    this.mode = preferServer && server ? 'server' : browser ? 'browser' : server ? 'server' : 'none';
    reportLiveMode(this.mode);
  }

  get supported(): boolean {
    return this.mode !== 'none';
  }

  get listening(): boolean {
    return this.active && !this.paused;
  }

  setLang(lang: Lang) {
    this.lang = lang;
    if (this.listening) {
      this.stopEngine();
      this.startEngine();
    }
  }

  start(onText: OnText) {
    if (!this.supported) return;
    this.onText = onText;
    this.active = true;
    this.paused = false;
    this.startEngine();
  }

  stop() {
    this.active = false;
    this.stopEngine();
    this.opts.onState?.('idle');
  }

  pause() {
    this.paused = true;
    this.stopEngine();
  }

  resume() {
    if (!this.active) return;
    this.paused = false;
    this.startEngine();
  }

  private startEngine() {
    if (this.mode === 'browser') this.startBrowser();
    else if (this.mode === 'server')
      this.startServer().catch(() => {
        // A dead mic track (after a call or backgrounding) can throw in MediaRecorder: say so, never die silently.
        this.opts.onState?.('error', 'mic');
      });
  }

  private stopEngine() {
    this.loop++;
    if (this.rec) {
      const r = this.rec;
      this.rec = null;
      r.onend = r.onresult = r.onerror = r.onspeechstart = null;
      try {
        r.abort();
      } catch {
        /* already stopped */
      }
    }
    this.serverStop?.();
    this.serverStop = null;
    this.opts.onLevel?.(0);
  }

  private startBrowser() {
    const Ctor = recognitionCtor();
    if (!Ctor || this.rec) return;
    const r = new Ctor();
    r.lang = langInfo(this.lang).bcp47;
    r.continuous = false;
    r.interimResults = !!this.opts.onInterim;
    r.maxAlternatives = 3;
    r.onspeechstart = () => ((this.hardErrors = 0), this.opts.onState?.('hearing'));
    r.onresult = (e: AnyRecognition) => {
      const res = e.results[e.results.length - 1];
      if (res.isFinal === false) {
        if (res[0]?.transcript) this.opts.onInterim?.(res[0].transcript);
        return;
      }
      const alts: string[] = [];
      for (let i = 0; i < res.length; i++) alts.push(res[i].transcript);
      if (alts[0]?.trim()) this.onText(alts[0], alts, null);
    };
    r.onerror = (e: AnyRecognition) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        this.active = false;
        this.opts.onState?.('error', e.error);
      } else if (e.error === 'network' || e.error === 'audio-capture') {
        // Offline Chrome or no mic device fails every restart: after 4 in a row, stop and say so instead of "Listening".
        if (++this.hardErrors >= 4) {
          this.active = false;
          this.opts.onState?.('error', 'down');
        }
      }
    };
    r.onend = () => {
      this.rec = null;
      // Keep the hands-free loop going, with a short pause so a fast no-speech end (iPhone) cannot spin.
      if (this.listening) setTimeout(() => this.listening && this.startBrowser(), 150);
    };
    this.rec = r;
    try {
      r.start();
      this.opts.onState?.('listening');
    } catch {
      this.rec = null;
    }
  }

  /**
   * A /api/stt call failed (offline, timeout). The first miss just listens again; the second in a row means the
   * network is down. Switch to the browser's recogniser if there is one, else stop and say so ("down": the screen
   * shows the arrows message) instead of showing "Listening" forever. Returns true when the loop was handled here.
   */
  private networkFailed(my: number): boolean {
    if (++this.netFails < 2 || my !== this.loop) return false;
    this.netFails = 0;
    if (recognitionCtor()) {
      this.mode = 'browser';
      reportLiveMode('browser');
      this.serverStop = null;
      if (this.listening) this.startBrowser();
    } else {
      this.active = false;
      this.serverStop = null;
      this.opts.onState?.('error', 'down');
    }
    return true;
  }

  /** Record one phrase from the shared mic, send it, repeat. */
  private async startServer() {
    const my = ++this.loop;
    if (!micStream() && !(await openMic())) {
      this.active = false;
      this.opts.onState?.('error', 'not-allowed');
      return;
    }
    const stream = micStream();
    if (!stream || my !== this.loop || !this.listening) return;

    // Optional neural detector (off unless ?vad=silero or the Experimental setting). Loads in the background;
    // until it is ready, and after any failure, the RMS detector below runs exactly as before.
    const gate = pageVad();
    void gate.ensure({ redemptionMs: this.opts.endSilenceMs ?? 900, minSpeechMs: this.opts.minSpeechMs ?? 250 });
    if (gate.ready && this.startVadPhrase(my, gate)) return;

    const mime = recorderMime();
    let recorder: MediaRecorder;
    try {
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    } catch {
      recorder = new MediaRecorder(stream);
    }
    const chunks: Blob[] = [];
    const maxWait = this.opts.maxWaitMs ?? 8000;
    const endSilence = this.opts.endSilenceMs ?? 900;
    const started = performance.now();
    let floor = 0.004; // running noise floor estimate
    let voicedMs = 0;
    let speechAt = 0;
    let lastVoice = 0;
    let outcome: 'send' | 'drop' | 'restart' | null = null;
    this.opts.onState?.('listening');

    const tick = setInterval(() => {
      const rms = micRms();
      const now = performance.now();
      this.opts.onLevel?.(Math.min(1, rms * 7));
      // Far-field: a voice from 3 m is often only 2-3x the room noise, so the gate sits lower than for a held phone.
      // Far speech (3 m, noise-suppressed) can sit only a few thousandths above the floor; 0.007 / 2.4x missed it at -26 dB.
      const threshold = Math.max(0.004, floor * 1.6);
      if (rms > threshold) {
        voicedMs += 50;
        lastVoice = now;
        // 250 ms of voice counts as speech; short clicks (the CPR beat, a tap) do not.
        if (!speechAt && voicedMs >= (this.opts.minSpeechMs ?? 250)) {
          speechAt = now;
          this.opts.onState?.('hearing');
        }
      } else {
        floor = floor * 0.97 + rms * 0.03;
        if (!speechAt && now - lastVoice > 400) voicedMs = 0;
      }
      if (speechAt && now - lastVoice > endSilence) end('send');
      else if (speechAt && now - speechAt > 20_000) end('send'); // Sarvam sync limit is 30 s
      else if (!speechAt && now - started > maxWait && now - lastVoice > 600) end('restart');
    }, 50);

    const end = (o: 'send' | 'drop' | 'restart') => {
      if (outcome) return;
      outcome = o;
      clearInterval(tick);
      if (recorder.state !== 'inactive') recorder.stop();
      else void onStop();
    };
    this.serverStop = () => end('drop');

    const onStop = async () => {
      this.opts.onLevel?.(0);
      if (outcome === 'send' && my === this.loop) {
        this.opts.onState?.('thinking');
        const type = recorder.mimeType || mime || 'audio/webm';
        try {
          const lang = this.opts.autoLang ? 'unknown' : langInfo(this.lang).bcp47;
          const res = await fetch(`/api/stt?lang=${encodeURIComponent(lang)}`, {
            method: 'POST',
            headers: { 'Content-Type': type.split(';')[0] },
            body: new Blob(chunks, { type }),
            signal: AbortSignal.timeout(12_000),
          });
          if (res.ok) {
            this.netFails = 0;
            const { text, lang: detected } = (await res.json()) as { text?: string; lang?: string | null };
            if (my === this.loop && text?.trim()) this.onText(text, [text], detected ?? null);
          } else if (res.status === 403 || res.status === 429 || res.status === 501 || res.status === 502) {
            // Server limit hit or no key: fall back to browser speech if we have it.
            this.opts.onState?.('error', 'server-limit');
            if (recognitionCtor()) {
              this.mode = 'browser';
              reportLiveMode('browser'); // the voice badge switches from Sarvam to browser
              this.serverStop = null;
              if (this.listening && my === this.loop) this.startBrowser();
              return;
            }
            if (this.networkFailed(my)) return; // no browser speech: after two in a row say voice is down
          } else if (res.status >= 500) {
            if (this.networkFailed(my)) return; // proxy or platform error (504, 503): the same as no network
          }
        } catch {
          // Network error or timeout: listen again, but not forever (see networkFailed).
          if (this.networkFailed(my)) return;
        }
      }
      if (outcome !== 'drop' && my === this.loop && this.listening) void this.startServer();
    };
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = () => void onStop();
    recorder.start(250);
  }

  /**
   * One phrase with the neural detector: it says when speech starts and ends, and the clip sent is just that speech
   * (16 kHz WAV, silence trimmed), so Sarvam gets fewer and shorter calls. Returns false if it could not be set up,
   * and the caller then uses the RMS detector. No MediaRecorder here: the detector already holds the audio.
   */
  private startVadPhrase(my: number, gate: VadGate): boolean {
    let outcome: 'send' | 'drop' | 'restart' | null = null;
    let tick: ReturnType<typeof setInterval> | undefined;
    let detach: (() => void) | undefined;
    try {
      const maxWait = this.opts.maxWaitMs ?? 8000;
      const started = performance.now();
      let speechAt = 0;
      let clip: Float32Array | null = null;
      this.opts.onState?.('listening');

      const end = (o: 'send' | 'drop' | 'restart') => {
        if (outcome) return;
        outcome = o;
        clearInterval(tick);
        detach?.();
        this.opts.onLevel?.(0);
        void finish();
      };
      const finish = async () => {
        if (outcome === 'send' && clip && my === this.loop) {
          this.opts.onState?.('thinking');
          this.opts.onSegment?.(clip);
          try {
            const lang = this.opts.autoLang ? 'unknown' : langInfo(this.lang).bcp47;
            const res = await fetch(`/api/stt?lang=${encodeURIComponent(lang)}`, {
              method: 'POST',
              headers: { 'Content-Type': 'audio/wav' },
              body: new Blob([pcmToWav(clip)], { type: 'audio/wav' }),
              signal: AbortSignal.timeout(12_000),
            });
            if (res.ok) {
              this.netFails = 0;
              const { text, lang: detected } = (await res.json()) as { text?: string; lang?: string | null };
              if (my === this.loop && text?.trim()) this.onText(text, [text], detected ?? null);
            } else if (res.status === 403 || res.status === 429 || res.status === 501 || res.status === 502) {
              this.opts.onState?.('error', 'server-limit');
              if (recognitionCtor()) {
                this.mode = 'browser';
                this.serverStop = null;
                if (this.listening && my === this.loop) this.startBrowser();
                return;
              }
              if (this.networkFailed(my)) return;
            } else if (res.status >= 500) {
              if (this.networkFailed(my)) return;
            }
          } catch {
            if (this.networkFailed(my)) return;
          }
        }
        if (outcome !== 'drop' && my === this.loop && this.listening) void this.startServer();
      };

      detach = gate.attach({
        onRealStart: () => {
          speechAt = performance.now();
          this.opts.onState?.('hearing');
        },
        onEnd: (pcm) => {
          clip = pcm;
          end('send');
        },
        onMisfire: () => {
          if (!speechAt) return;
          speechAt = 0;
          this.opts.onState?.('listening');
        },
      });
      this.serverStop = () => end('drop');
      // Level meter, the no-speech timeout and the 20 s cap (Sarvam's sync limit is 30 s).
      tick = setInterval(() => {
        const now = performance.now();
        this.opts.onLevel?.(Math.min(1, micRms() * 7));
        if (speechAt && now - speechAt > 20_000) end('restart');
        else if (!speechAt && now - started > maxWait) end('restart');
      }, 50);
      return true;
    } catch (e) {
      clearInterval(tick);
      detach?.();
      gate.fail('speech detector failed to run, using the volume detector', e);
      return false;
    }
  }
}

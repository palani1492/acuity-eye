import { Listener, type ListenState } from './listen';
import { parseAlternatives } from './answers';
import { canUseMic } from './mic';
import { refreshVoiceBadges } from './voice-status';
import type { Answer } from './staircase';
import type { Lang } from './langs';

export interface Heard {
  answer: Answer;
  /** "no, left": replaces the previous answer. */
  correction: boolean;
  text: string;
}

export interface VoiceHandlers<T> {
  onAnswer: (value: T, text: string) => void;
  /** Speech came in but held no answer. `misses` counts in a row; reset by a clear answer. */
  onUnclear: (misses: number, text: string) => void;
  /** True: drop this phrase silently (no answer, no miss). */
  ignore?: (text: string) => boolean;
  onState?: (s: ListenState, detail?: string) => void;
}

/** Spoken direction for the acuity test. */
export function parseDirection(alts: string[], lang: Lang): Omit<Heard, 'text'> | null {
  const p = parseAlternatives(alts, lang);
  return p.kind === 'answer' ? { answer: p.answer, correction: p.correction } : null;
}

let serverStt = false;
/** Ask the server once whether a speech-to-text key is set. Keyless (the default) means browser speech only. */
export async function loadConfig(): Promise<void> {
  try {
    const r = await fetch('/api/config', { signal: AbortSignal.timeout(3000) });
    if (r.ok) serverStt = !!((await r.json()) as { stt?: boolean }).stt;
    refreshVoiceBadges();
  } catch {
    /* offline: browser speech or tap */
  }
}

/** True when the server has a speech key (from /api/config). */
export const serverSttOn = () => serverStt;

export function voiceSupported(): boolean {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as any;
  return !!(w.SpeechRecognition ?? w.webkitSpeechRecognition) || (serverStt && canUseMic());
}

/** Spoken replies, parsed by `parse`. Tap input is never replaced, only joined. */
export class VoiceInput<T> {
  private l: Listener;
  private misses = 0;
  constructor(
    private lang: Lang,
    private parse: (alts: string[], lang: Lang) => T | null,
    private h: VoiceHandlers<T>,
  ) {
    this.l = new Listener(lang, { serverStt, maxWaitMs: 6000, endSilenceMs: 260, minSpeechMs: 100, onState: h.onState });
  }
  get supported() {
    return this.l.supported;
  }
  start() {
    this.l.start((text, alts) => {
      if (this.h.ignore?.(text)) return; // e.g. the app's own question heard back while it is still being read
      const v = this.parse([text, ...alts], this.lang);
      if (v !== null) {
        this.misses = 0;
        this.h.onAnswer(v, text);
      } else this.h.onUnclear(++this.misses, text);
    });
  }
  pause() {
    this.l.pause();
  }
  resume() {
    this.l.resume();
  }
  stop() {
    this.l.stop();
  }
}

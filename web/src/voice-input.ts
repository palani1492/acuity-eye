import { Listener, type ListenState } from './listen';
import { parseAlternatives } from './answers';
import { canUseMic } from './mic';
import type { Answer } from './staircase';
import type { Lang } from './langs';

export interface Heard {
  answer: Answer;
  /** "no, left": replaces the previous answer. */
  correction: boolean;
  text: string;
}

export interface VoiceHandlers {
  onAnswer: (h: Heard) => void;
  /** Speech came in but held no answer. `misses` counts in a row; reset by a clear answer. */
  onUnclear: (misses: number, text: string) => void;
  onState?: (s: ListenState, detail?: string) => void;
}

let serverStt = false;
/** Ask the server once whether a speech-to-text key is set. Keyless (the default) means browser speech only. */
export async function loadConfig(): Promise<void> {
  try {
    const r = await fetch('/api/config', { signal: AbortSignal.timeout(3000) });
    if (r.ok) serverStt = !!((await r.json()) as { stt?: boolean }).stt;
  } catch {
    /* offline: browser speech or tap */
  }
}

export function voiceSupported(): boolean {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as any;
  return !!(w.SpeechRecognition ?? w.webkitSpeechRecognition) || (serverStt && canUseMic());
}

/** Spoken answers for the acuity test. Tap input is never replaced, only joined. */
export class VoiceInput {
  private l: Listener;
  private misses = 0;
  constructor(
    private lang: Lang,
    private h: VoiceHandlers,
  ) {
    this.l = new Listener(lang, { serverStt, maxWaitMs: 6000, endSilenceMs: 550, minSpeechMs: 140, onState: h.onState });
  }
  get supported() {
    return this.l.supported;
  }
  start() {
    this.l.start((text, alts) => {
      const p = parseAlternatives([text, ...alts], this.lang);
      if (p.kind === 'answer') {
        this.misses = 0;
        this.h.onAnswer({ answer: p.answer, correction: p.correction, text });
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

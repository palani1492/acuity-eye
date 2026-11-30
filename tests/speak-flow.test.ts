import { describe, it, expect, vi, afterEach } from 'vitest';
import copyJson from '../web/src/data/copy.json';
const copy = copyJson as Record<string, Record<string, string>>;

/** Minimal <html> and speechSynthesis so speak.ts can be driven in node. */
function setup(opts: { audioEnds?: boolean; voices?: unknown[] } = {}) {
  const attrs = new Set<string>();
  vi.stubGlobal('document', { documentElement: { setAttribute: (k: string) => attrs.add(k), removeAttribute: (k: string) => attrs.delete(k) } });
  const spoken: { text: string; voice: unknown }[] = [];
  const synth = {
    getVoices: vi.fn(() => opts.voices ?? []),
    speak: (u: { text: string; voice: unknown; onend?: () => void }) => {
      spoken.push({ text: u.text, voice: u.voice });
      setTimeout(() => u.onend?.(), 5);
    },
    cancel: () => {},
    addEventListener: () => {},
  };
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      text: string;
      voice: unknown;
      lang = '';
      rate = 1;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(t: string) {
        this.text = t;
      }
    },
  );
  const played: string[] = [];
  vi.stubGlobal(
    'Audio',
    class {
      src = '';
      duration = 1;
      ended = false;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onpause: (() => void) | null = null;
      play() {
        played.push(this.src);
        if (opts.audioEnds) setTimeout(() => this.onended?.(), 5);
        return Promise.resolve();
      }
      pause() {}
    },
  );
  return { attrs, spoken, played, synth };
}
const v = (name: string, lang: string) => ({ name, lang, localService: true, default: false, voiceURI: name });

describe('speakStep', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('plays the clip when its text is current, and clears data-speaking after', async () => {
    const { attrs, played } = setup({ audioEnds: true });
    vi.resetModules();
    const { speakStep } = await import('../web/src/speak');
    const p = speakStep('eye.how', copy['eye.how'].en, 'en');
    expect(attrs.has('data-speaking')).toBe(true);
    expect(await p).toBe('audio');
    expect(played).toEqual(['/audio/en/eye.how.mp3']);
    expect(attrs.has('data-speaking')).toBe(false);
  });

  it('speaks the text instead of a stale clip (copy edited after recording)', async () => {
    const { played, spoken } = setup({ audioEnds: true, voices: [v('Veena', 'en-IN')] });
    vi.resetModules();
    const { speakStep } = await import('../web/src/speak');
    expect(await speakStep('eye.how', 'New words that no clip says', 'en')).toBe('tts');
    expect(played).toEqual([]);
    expect(spoken[0].text).toBe('New words that no clip says');
  });

  it('clears data-speaking when stopped, and a newer prompt keeps it on', async () => {
    const { attrs } = setup({ voices: [v('Veena', 'en-IN')] });
    vi.resetModules();
    const { speakStep, stopSpeaking } = await import('../web/src/speak');
    const first = speakStep('x', 'one', 'en');
    stopSpeaking();
    expect(attrs.has('data-speaking')).toBe(false);
    await first;
    expect(attrs.has('data-speaking')).toBe(false);
    const a = speakStep('x', 'one', 'en');
    const b = speakStep('y', 'two', 'en'); // cuts a off
    await a;
    expect(attrs.has('data-speaking')).toBe(true); // b is still speaking: a ending must not clear the flag
    await b;
    expect(attrs.has('data-speaking')).toBe(false);
  });

  it('keeps the same fallback voice for a language all session', async () => {
    const voices = [v('Veena', 'en-IN')];
    const { spoken } = setup({ voices });
    vi.resetModules();
    const { speakStep } = await import('../web/src/speak');
    await speakStep('x', 'one', 'en');
    voices.push(v('Aditi Enhanced', 'en-IN')); // a better voice shows up later: no switch mid-session
    await speakStep('x', 'two', 'en');
    expect(spoken.map((s) => (s.voice as { name: string }).name)).toEqual(['Veena', 'Veena']);
  });

  it('does not wait for voices again when a language has none', async () => {
    vi.useFakeTimers();
    setup({ voices: [] });
    vi.resetModules();
    const { speakStep } = await import('../web/src/speak');
    const p1 = speakStep('x', 'one', 'ta');
    await vi.advanceTimersByTimeAsync(900);
    expect(await p1).toBe('none');
    let done = false;
    void speakStep('x', 'two', 'ta').then(() => (done = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toBe(true);
  });
});

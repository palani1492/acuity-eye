import { describe, expect, it } from 'vitest';
import { pickVoice } from '../web/src/speak';

const v = (name: string, lang: string, localService = true) => ({ name, lang, localService, default: false, voiceURI: name }) as SpeechSynthesisVoice;

describe('pickVoice: one female voice, like the clips', () => {
  it('prefers a female Indian English voice over the male one listed first (iPhone)', () => {
    expect(pickVoice([v('Rishi', 'en-IN'), v('Veena', 'en-IN')], 'en')?.name).toBe('Veena');
  });
  it('prefers an enhanced female voice', () => {
    expect(pickVoice([v('Lekha', 'hi-IN'), v('Lekha (Enhanced)', 'hi-IN')], 'hi')?.name).toBe('Lekha (Enhanced)');
  });
  it('still uses the only voice for the language, and never another language', () => {
    expect(pickVoice([v('Rishi', 'en-IN')], 'en')?.name).toBe('Rishi');
    expect(pickVoice([v('Samantha', 'en-US')], 'ta')).toBeUndefined();
  });
});

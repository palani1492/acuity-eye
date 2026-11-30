import { describe, it, expect } from 'vitest';
import { trialSummary, type SpeechTrial } from '../web/src/speechtest';

const r = (lang: SpeechTrial['lang'], want: SpeechTrial['want'], got: SpeechTrial['got'], heard: string, who = 'A'): SpeechTrial => ({ who, lang, want, got, heard, ok: got === want, engine: 'sarvam', at: 0 });

describe('voice accuracy summary', () => {
  it('counts per language and lists each miss with what was heard', () => {
    const s = trialSummary([r('ta', 'left', 'left', 'இடது'), r('ta', 'up', null, 'மேல போ', 'B'), r('hi', 'right', 'right', 'दाएं')]);
    expect(s).toContain('Tamil: 1/2 (50%), 2 speakers, sarvam');
    expect(s).toContain('Hindi: 1/1 (100%), 1 speaker, sarvam');
    expect(s).toContain('ta up: heard "மேல போ" → nothing');
    expect(s).not.toContain('Kannada');
  });
});

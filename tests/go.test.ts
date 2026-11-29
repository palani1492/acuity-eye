import { describe, it, expect } from 'vitest';
import { parseGo } from '../web/src/replies';

describe('parseGo: start the next eye hands-free', () => {
  it('start words and yes start, in every language', () => {
    for (const [t, l] of [['start', 'en'], ['ready', 'en'], ['yes', 'en'], ['ok go', 'en'], ['தொடங்கு', 'ta'], ['ரெடி', 'ta'], ['சரி', 'ta'], ['शुरू', 'hi'], ['हाँ', 'hi'], ['ಶುರು', 'kn'], ['ಹೌದು', 'kn']] as const) expect(parseGo(t, l), t).toBe('go');
  });
  it('wait, stop and no pause the countdown', () => {
    for (const [t, l] of [['wait', 'en'], ['stop', 'en'], ['no', 'en'], ['இரு', 'ta'], ['இல்ல', 'ta'], ['रुको', 'hi'], ['नहीं', 'hi'], ['ನಿಲ್ಲಿ', 'kn']] as const) expect(parseGo(t, l), t).toBe('wait');
  });
  it('skip words skip (pinhole)', () => {
    for (const [t, l] of [['skip', 'en'], ['வேண்டாம்', 'ta'], ['छोड़ो', 'hi'], ['ಬೇಡ', 'kn']] as const) expect(parseGo(t, l), t).toBe('skip');
  });
  it('anything else is unclear', () => {
    expect(parseGo('left', 'en')).toBeNull();
    expect(parseGo('', 'en')).toBeNull();
    expect(parseGo('yes wait', 'en')).toBeNull();
  });
});

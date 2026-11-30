import { describe, it, expect, vi, afterEach } from 'vitest';

// iPhone Safari mutes an open mic stream when speechSynthesis speaks (WebKit 218815): the second eye lost the mic.
vi.mock('../web/src/mic', () => ({ micStream: vi.fn(() => ({ live: true })) }));

describe('speech synthesis while the mic is open', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('unlockAudio, a missing clip and stopSpeaking never call speechSynthesis', async () => {
    const speak = vi.fn();
    const cancel = vi.fn();
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5 });
    vi.stubGlobal('document', { documentElement: { setAttribute: () => {}, removeAttribute: () => {} } });
    vi.stubGlobal('speechSynthesis', { speak, cancel, getVoices: () => [{ name: 'x', lang: 'en-IN', localService: true }], speaking: false, pending: false, addEventListener: () => {} });
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
    vi.stubGlobal('Audio', class { src = ''; play() { return Promise.reject(new Error('no clip')); } pause() {} });
    const { unlockAudio, speakStep, stopSpeaking } = await import('../web/src/speak');
    unlockAudio();
    expect(await speakStep('no-such-clip', 'Hello', 'en')).toBe('none');
    stopSpeaking();
    expect(speak).not.toHaveBeenCalled();
    expect(cancel).not.toHaveBeenCalled();
  });
});

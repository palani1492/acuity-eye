import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

let loud = false;
vi.mock('../web/src/mic', () => ({
  canUseMic: () => true,
  micStream: () => ({ live: true }),
  openMic: async () => true,
  micRms: () => (loud ? 0.2 : 0),
  recorderMime: () => '',
}));
vi.mock('../web/src/vad', () => ({
  pageVad: () => ({ ensure: async () => {}, ready: false }),
  pcmToWav: () => new ArrayBuffer(0),
}));
vi.mock('../web/src/voice-status', () => ({ reportLiveMode: vi.fn() }));

class FakeRecorder {
  state = 'inactive';
  mimeType = 'audio/webm';
  ondataavailable: unknown = null;
  onstop: (() => void) | null = null;
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.onstop?.();
  }
}

/** Speak for 400 ms, then stay quiet long enough to end the phrase. */
async function onePhrase() {
  loud = true;
  await vi.advanceTimersByTimeAsync(400);
  loud = false;
  await vi.advanceTimersByTimeAsync(600);
}

describe('server speech with no network', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('MediaRecorder', FakeRecorder);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('two failed calls in a row: stop and say voice is down (no browser speech to fall back on)', async () => {
    const { Listener } = await import('../web/src/listen');
    const states: [string, string | undefined][] = [];
    const l = new Listener('en', { serverStt: true, endSilenceMs: 260, minSpeechMs: 100, onState: (s, d) => states.push([s, d]) });
    expect(l.mode).toBe('server');
    l.start(() => {});
    await onePhrase();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(states.some(([s]) => s === 'error')).toBe(false); // one miss: just listen again
    await onePhrase();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(states).toContainEqual(['error', 'down']);
    expect(l.listening).toBe(false);
    await onePhrase();
    expect(fetchMock).toHaveBeenCalledTimes(2); // no more silent retries
  });

  it('with browser speech available: switch to it after two failures', async () => {
    const started = vi.fn();
    vi.stubGlobal('window', {
      SpeechRecognition: class {
        start = started;
        abort() {}
      },
    });
    const { Listener } = await import('../web/src/listen');
    const l = new Listener('en', { serverStt: true, endSilenceMs: 260, minSpeechMs: 100 });
    expect(l.mode).toBe('server');
    l.start(() => {});
    await onePhrase();
    expect(l.mode).toBe('server');
    await onePhrase();
    expect(l.mode).toBe('browser');
    expect(started).toHaveBeenCalled();
    expect(l.listening).toBe(true);
  });

  it('a good reply in between resets the count', async () => {
    const { Listener } = await import('../web/src/listen');
    const states: string[] = [];
    const l = new Listener('en', { serverStt: true, endSilenceMs: 260, minSpeechMs: 100, onState: (s) => states.push(s) });
    l.start(() => {});
    fetchMock.mockRejectedValueOnce(new TypeError('x'));
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ text: '', lang: null }) });
    fetchMock.mockRejectedValueOnce(new TypeError('x'));
    await onePhrase();
    await onePhrase();
    await onePhrase();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(states).not.toContain('error');
    expect(l.listening).toBe(true);
    l.stop();
  });
});

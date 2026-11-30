import { describe, it, expect, vi, afterEach } from 'vitest';
import copyJson from '../web/src/data/copy.json';
import { setCalibration, validCalibration, MIN_SCREEN_MM } from '../web/src/store';

const copy = copyJson as Record<string, Record<string, string>>;

describe('saved card size', () => {
  it('keeps a size made at this zoom that gives a real phone width', () => {
    setCalibration({ pxPerMm: 6.04, dpr: 3, at: '' }); // iPhone 16 Pro Max: 440 px is about 73 mm
    expect(validCalibration(3, 440)?.pxPerMm).toBe(6.04);
  });
  it('drops a size that would make the screen narrower than 50 mm (card dragged too wide)', () => {
    setCalibration({ pxPerMm: 9.1, dpr: 3, at: '' }); // 440 / 9.1 = 48 mm
    expect(440 / 9.1).toBeLessThan(MIN_SCREEN_MM);
    expect(validCalibration(3, 440)).toBeNull();
  });
  it('drops a size made at another zoom, and a zero size', () => {
    setCalibration({ pxPerMm: 6, dpr: 2, at: '' });
    expect(validCalibration(3, 440)).toBeNull();
    setCalibration({ pxPerMm: 0, dpr: 3, at: '' });
    expect(validCalibration(3, 440)).toBeNull();
  });
});

/** A fake <audio> whose play() resolves and which then never fires "ended": what iPhone Safari can do with the mic open. */
class StuckAudio {
  src = '';
  duration = 1.2;
  ended = false;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onpause: (() => void) | null = null;
  play() {
    return Promise.resolve();
  }
  pause() {}
}

describe('clip player never hangs', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it('a started clip that never ends is given up after its length plus 1.5 s', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('Audio', StuckAudio);
    vi.resetModules();
    const { speakStep } = await import('../web/src/speak');
    let done = false;
    const p = speakStep('eye.how', copy['eye.how'].en, 'en').then((r) => ((done = true), r));
    await vi.advanceTimersByTimeAsync(2000);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(done).toBe(true);
    expect(await p).toBe('audio');
  });
  it('a clip whose play() never settles counts as failed after 4 s', async () => {
    vi.useFakeTimers();
    class Pending extends StuckAudio {
      play() {
        return new Promise<void>(() => {});
      }
    }
    vi.stubGlobal('Audio', Pending);
    vi.resetModules(); // a fresh module: the player element is made once per page
    const { speakStep } = await import('../web/src/speak');
    let r: string | null = null;
    void speakStep('eye.how', copy['eye.how'].en, 'en').then((x) => (r = x));
    await vi.advanceTimersByTimeAsync(4100);
    expect(r).toBe('none'); // no speech voice in the test env either
  });
});

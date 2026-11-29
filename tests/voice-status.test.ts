import { describe, expect, it } from 'vitest';
import { voicePath, type PathInput } from '../web/src/voice-status';

const base: PathInput = { sample: false, voiceSetting: true, supported: true, live: null, serverStt: false, canMic: true, browserRec: true };
const p = (o: Partial<PathInput>) => voicePath({ ...base, ...o });

describe('voice status path', () => {
  it('sample run wins', () => expect(p({ sample: true, serverStt: true })).toBe('sample'));
  it('off when the setting is off or nothing is supported', () => {
    expect(p({ voiceSetting: false })).toBe('off');
    expect(p({ supported: false })).toBe('off');
  });
  it('predicts before a listener exists', () => {
    expect(p({ serverStt: false })).toBe('browser');
    expect(p({ serverStt: true })).toBe('sarvam');
    expect(p({ serverStt: true, canMic: false })).toBe('browser');
    expect(p({ browserRec: false })).toBe('off');
  });
  it('follows the live listener, including the fall back to the browser', () => {
    expect(p({ serverStt: true, live: 'server' })).toBe('sarvam');
    expect(p({ serverStt: true, live: 'browser' })).toBe('browser');
    expect(p({ live: 'none' })).toBe('off');
  });
  it('own voice when enrolled', () => expect(p({ own: true, live: 'browser' })).toBe('own'));
});

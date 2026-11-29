import { describe, it, expect, vi } from 'vitest';
import { VadGate, vadRequested, pcmToWav, type DetectorFactory, type VadCallbacks } from '../web/src/vad';

const OPTS = { redemptionMs: 550, minSpeechMs: 140 };

function fakeFactory(over: { loadFails?: boolean; startFails?: boolean } = {}) {
  const log: { cb?: VadCallbacks; destroyed: number; made: number } = { destroyed: 0, made: 0 };
  const factory: DetectorFactory = async (cb) => {
    log.made++;
    if (over.loadFails) throw new Error('model 404');
    log.cb = cb;
    return {
      start: async () => {
        if (over.startFails) throw new Error('no worklet');
      },
      destroy: async () => void log.destroyed++,
    };
  };
  return { factory, log };
}

describe('vadRequested', () => {
  it('is off by default', () => {
    expect(vadRequested('', undefined)).toBe(false);
    expect(vadRequested('?fast=1', false)).toBe(false);
  });
  it('turns on from the query flag or the setting; the flag wins', () => {
    expect(vadRequested('?vad=silero', undefined)).toBe(true);
    expect(vadRequested('', true)).toBe(true);
    expect(vadRequested('?vad=off', true)).toBe(false);
    expect(vadRequested('?vad=other', false)).toBe(false);
  });
});

describe('VadGate selection and fallback', () => {
  it('off: never builds the detector and is never ready', async () => {
    const { factory, log } = fakeFactory();
    const g = new VadGate(false, factory, vi.fn());
    await g.ensure(OPTS);
    expect(g.status).toBe('off');
    expect(g.ready).toBe(false);
    expect(log.made).toBe(0);
  });

  it('on: loads once and becomes ready; ensure is idempotent', async () => {
    const { factory, log } = fakeFactory();
    const g = new VadGate(true, factory, vi.fn());
    expect(g.ready).toBe(false);
    await Promise.all([g.ensure(OPTS), g.ensure(OPTS)]);
    await g.ensure(OPTS);
    expect(g.ready).toBe(true);
    expect(log.made).toBe(1);
  });

  it('load failure falls back silently, logs once, and does not retry', async () => {
    const { factory, log } = fakeFactory({ loadFails: true });
    const logger = vi.fn();
    const g = new VadGate(true, factory, logger);
    await g.ensure(OPTS);
    await g.ensure(OPTS);
    expect(g.status).toBe('failed');
    expect(g.ready).toBe(false);
    expect(log.made).toBe(1);
    expect(logger).toHaveBeenCalledTimes(1);
  });

  it('start failure also falls back', async () => {
    const { factory } = fakeFactory({ startFails: true });
    const logger = vi.fn();
    const g = new VadGate(true, factory, logger);
    await g.ensure(OPTS);
    expect(g.ready).toBe(false);
    expect(logger).toHaveBeenCalledTimes(1);
  });

  it('routes events to the attached phrase only, and detach stops them', async () => {
    const { factory, log } = fakeFactory();
    const g = new VadGate(true, factory, vi.fn());
    await g.ensure(OPTS);
    const h = { onRealStart: vi.fn(), onEnd: vi.fn(), onMisfire: vi.fn() };
    log.cb!.onRealStart(); // nobody attached: ignored
    const detach = g.attach(h);
    log.cb!.onRealStart();
    const pcm = new Float32Array(10);
    log.cb!.onEnd(pcm);
    expect(h.onRealStart).toHaveBeenCalledTimes(1);
    expect(h.onEnd).toHaveBeenCalledWith(pcm);
    detach();
    log.cb!.onEnd(pcm);
    expect(h.onEnd).toHaveBeenCalledTimes(1);
  });

  it('a throwing handler drops the gate to the RMS fallback and destroys the detector', async () => {
    const { factory, log } = fakeFactory();
    const logger = vi.fn();
    const g = new VadGate(true, factory, logger);
    await g.ensure(OPTS);
    g.attach({ onRealStart: () => { throw new Error('boom'); }, onEnd: vi.fn(), onMisfire: vi.fn() });
    log.cb!.onRealStart();
    log.cb!.onRealStart();
    expect(g.ready).toBe(false);
    expect(logger).toHaveBeenCalledTimes(1);
    expect(log.destroyed).toBe(1);
  });
});

describe('pcmToWav', () => {
  it('writes a 16 kHz mono 16-bit PCM header and clamps samples', () => {
    const wav = pcmToWav(new Float32Array([0, 0.5, -1, 2]));
    const v = new DataView(wav.buffer);
    const tag = (o: number) => String.fromCharCode(...wav.slice(o, o + 4));
    expect([tag(0), tag(8), tag(36)]).toEqual(['RIFF', 'WAVE', 'data']);
    expect(v.getUint16(20, true)).toBe(1);
    expect(v.getUint16(22, true)).toBe(1);
    expect(v.getUint32(24, true)).toBe(16000);
    expect(v.getUint16(34, true)).toBe(16);
    expect(v.getUint32(40, true)).toBe(8);
    expect(wav.length).toBe(44 + 8);
    expect(v.getInt16(46, true)).toBe(16384);
    expect(v.getInt16(48, true)).toBe(-32767);
    expect(v.getInt16(50, true)).toBe(32767);
  });
});

import { describe, it, expect } from 'vitest';
import { fft, mfcc, withDeltas, dtw, VoiceKey, extractFeatures, resample, SAMPLE_RATE } from '../web/src/voicekey';

function lcg(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296) - 0.5;
}
/** Synthetic "word": a chirp-ish tone sequence with an envelope, padded by quiet noise. */
function word(freqs: number[], seg = 0.12, stretch = 1, seed = 1): Float32Array {
  const r = lcg(seed);
  const segN = Math.floor(seg * stretch * SAMPLE_RATE);
  const pad = Math.floor(0.3 * SAMPLE_RATE);
  const out = new Float32Array(pad * 2 + segN * freqs.length);
  for (let i = 0; i < out.length; i++) out[i] = r() * 0.002;
  let ph = 0;
  freqs.forEach((f, k) => {
    for (let i = 0; i < segN; i++) {
      ph += (2 * Math.PI * f) / SAMPLE_RATE;
      const env = Math.sin((Math.PI * i) / segN) ** 0.5;
      out[pad + k * segN + i] += 0.5 * env * (Math.sin(ph) + 0.4 * Math.sin(2.1 * ph));
    }
  });
  return out;
}

describe('fft', () => {
  it('peaks at the sine bin', () => {
    const n = 512, bin = 37;
    const re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = Math.sin((2 * Math.PI * bin * i) / n);
    fft(re, im);
    let best = 0, bv = 0;
    for (let k = 0; k < n / 2; k++) { const m = Math.hypot(re[k], im[k]); if (m > bv) { bv = m; best = k; } }
    expect(best).toBe(bin);
    expect(bv).toBeCloseTo(n / 2, 3);
  });
});

describe('mfcc', () => {
  it('has the expected shape', () => {
    const x = new Float32Array(SAMPLE_RATE); // 1 s
    for (let i = 0; i < x.length; i++) x[i] = Math.sin(i * 0.3) * 0.3;
    const c = mfcc(x);
    expect(c.length).toBe(Math.floor((16000 - 400) / 160) + 1);
    expect(c[0].length).toBe(13);
    const f = withDeltas(c);
    expect(f.dim).toBe(26);
    expect(f.n).toBe(c.length);
    expect(f.data.length).toBe(f.n * f.dim);
  });
});

describe('dtw', () => {
  const a = extractFeatures(word([300, 800, 1500], 0.12, 1, 1))!;
  const b = extractFeatures(word([500, 2000, 900, 400], 0.1, 1, 2))!;
  it('self distance is 0 and distance is symmetric', () => {
    expect(a).not.toBeNull();
    expect(dtw(a, a)).toBe(0);
    expect(dtw(a, b)).toBeCloseTo(dtw(b, a), 9);
    expect(dtw(a, b)).toBeGreaterThan(0);
  });
});

describe('VoiceKey', () => {
  const A = [300, 800, 1500], B = [1800, 600, 2200];
  const mk = () => {
    const k = new VoiceKey();
    k.enrol('a', word(A, 0.12, 1, 1));
    k.enrol('a', word(A, 0.12, 1.05, 2));
    k.enrol('b', word(B, 0.12, 1, 3));
    k.enrol('b', word(B, 0.12, 0.95, 4));
    return k;
  };
  it('matches a time-stretched copy to its own label', () => {
    const k = mk();
    expect(k.templateCount).toBe(4);
    const m = k.match(word(A, 0.12, 1.25, 9));
    expect(m.ranked[0].label).toBe('a');
    expect(m.ranked[0].distance).toBeLessThan(m.ranked[1].distance);
    const m2 = k.match(word(B, 0.12, 0.8, 10));
    expect(m2.ranked[0].label).toBe('b');
  });
  it('round-trips through JSON', () => {
    const k = mk();
    const k2 = VoiceKey.fromJSON(JSON.parse(JSON.stringify(k.toJSON())));
    expect(k2.templateCount).toBe(4);
    const x = word(A, 0.12, 1.1, 11);
    const r1 = k.match(x), r2 = k2.match(x);
    expect(r2.ranked[0].label).toBe(r1.ranked[0].label);
    expect(r2.ranked[0].distance).toBeCloseTo(r1.ranked[0].distance, 2);
  });
  it('returns null label for silence and stationary noise', () => {
    const k = mk();
    const sil = new Float32Array(SAMPLE_RATE);
    expect(k.match(sil).label).toBeNull();
    const r = lcg(5);
    const noise = new Float32Array(SAMPLE_RATE * 2);
    for (let i = 0; i < noise.length; i++) noise[i] = r() * 0.2;
    const m = k.match(noise);
    expect(m.label).toBeNull();
    expect(m.confident).toBe(false);
  });
  it('resample converts 48 kHz length', () => {
    const y = resample(new Float32Array(48000), 48000);
    expect(Math.abs(y.length - 16000)).toBeLessThanOrEqual(1);
  });
});


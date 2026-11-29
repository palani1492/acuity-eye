/**
 * voicekey: speaker-dependent "own-voice matcher" for a closed vocabulary.
 * The person says each answer word twice during setup; later answers are
 * matched to those templates with MFCC + DTW. Keyless, offline, any language.
 * Pure TypeScript, no DOM: runs in the browser and in Node.
 */

export const SAMPLE_RATE = 16000;

/**
 * Decision thresholds. Chosen by grid search on the DEV half of the synthetic
 * far-field evaluation in eval/voicekey (see RESULTS.md): maximise
 * correct-confident while keeping wrong-confident <= 1% and out-of-vocabulary
 * accept <= 3% (soft caps), pooled over 20/10/5 dB SNR. Re-tune on real recordings before
 * trusting them.
 *  - MAX_DISTANCE: best label's DTW distance must be below this (absolute).
 *  - MIN_REL_MARGIN: (second - best) / second, second = best distance of a
 *    DIFFERENT label, must be at least this.
 */
export const MAX_DISTANCE = 13.2;
export const MIN_REL_MARGIN = 0.06;

const FRAME_LEN = 400; // 25 ms
const HOP = 160; // 10 ms
const NFFT = 512;
const N_MEL = 26;
const N_CEP = 13;
const PREEMPH = 0.97;
const DELTA_N = 2;
const DTW_BAND = 0.25;
const MIN_DUR = 0.12; // s, trimmed utterance limits
const MAX_DUR = 3.0;
const TRIM_MIN_RANGE_DB = 6;

// ---------- resample ----------

/** Linear-interpolation resample from `rate` Hz to 16 kHz. */
export function resample(from: Float32Array, rate: number): Float32Array {
  if (rate === SAMPLE_RATE) return from;
  const ratio = rate / SAMPLE_RATE;
  const n = Math.max(0, Math.floor((from.length - 1) / ratio) + 1);
  const out = new Float32Array(n);
  // crude anti-alias for downsampling: box average over the step
  const w = Math.max(1, Math.round(ratio));
  for (let i = 0; i < n; i++) {
    const p = i * ratio;
    const i0 = Math.floor(p);
    const f = p - i0;
    const a = from[i0] ?? 0;
    const b = from[i0 + 1] ?? a;
    let v = a + (b - a) * f;
    if (w > 1) {
      let s = 0;
      let c = 0;
      for (let k = -(w >> 1); k <= w >> 1; k++) {
        const x = from[i0 + k];
        if (x !== undefined) {
          s += x;
          c++;
        }
      }
      v = s / c;
    }
    out[i] = v;
  }
  return out;
}

// ---------- FFT ----------

const twCache = new Map<number, { cos: Float64Array; sin: Float64Array; rev: Uint32Array }>();

function plan(n: number) {
  let p = twCache.get(n);
  if (!p) {
    const cos = new Float64Array(n / 2);
    const sin = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) {
      cos[i] = Math.cos((2 * Math.PI * i) / n);
      sin[i] = -Math.sin((2 * Math.PI * i) / n);
    }
    const rev = new Uint32Array(n);
    const bits = Math.log2(n);
    for (let i = 0; i < n; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
      rev[i] = r;
    }
    p = { cos, sin, rev };
    twCache.set(n, p);
  }
  return p;
}

/** In-place radix-2 complex FFT (forward). Length must be a power of two. */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  if (n & (n - 1)) throw new Error('fft length must be a power of two');
  const { cos, sin, rev } = plan(n);
  for (let i = 0; i < n; i++) {
    const j = rev[i];
    if (j > i) {
      let t = re[i];
      re[i] = re[j];
      re[j] = t;
      t = im[i];
      im[i] = im[j];
      im[j] = t;
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = n / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0, t = 0; k < half; k++, t += step) {
        const a = start + k;
        const b = a + half;
        const wr = cos[t];
        const wi = sin[t];
        const xr = re[b] * wr - im[b] * wi;
        const xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
      }
    }
  }
}

/** Inverse FFT via conjugation trick (used by the eval for convolution). */
export function ifft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 0; i < n; i++) im[i] = -im[i];
  fft(re, im);
  for (let i = 0; i < n; i++) {
    re[i] /= n;
    im[i] = -im[i] / n;
  }
}

// ---------- endpoint trim ----------

/** Drop leading/trailing silence, adaptive to the noise floor. Empty array = no speech found. */
export function trim(pcm: Float32Array): Float32Array {
  const r = trimRange(pcm);
  return r ? pcm.subarray(r[0], r[1]) : new Float32Array(0);
}

/** [start, end) sample range of the speech, or null. */
export function trimRange(pcm: Float32Array): [number, number] | null {
  const nf = Math.floor((pcm.length - FRAME_LEN) / HOP) + 1;
  if (nf < 5) return null;
  const e = new Float64Array(nf);
  for (let f = 0; f < nf; f++) {
    let s = 0;
    const o = f * HOP;
    for (let i = 0; i < FRAME_LEN; i++) s += pcm[o + i] * pcm[o + i];
    e[f] = 10 * Math.log10(s / FRAME_LEN + 1e-10);
  }
  const sorted = Array.from(e).sort((a, b) => a - b);
  const floor = sorted[Math.floor(nf * 0.1)];
  const peak = sorted[nf - 1];
  const range = peak - floor;
  if (range < TRIM_MIN_RANGE_DB || peak < -70) return null;
  const thr = floor + Math.max(TRIM_MIN_RANGE_DB, 0.3 * range);
  const run = 3;
  const above = (f: number) => e[f] > thr;
  let first = -1;
  for (let f = 0; f + run <= nf; f++) {
    if (above(f) && above(f + 1) && above(f + 2)) {
      first = f;
      break;
    }
  }
  if (first < 0) return null;
  let last = first;
  for (let f = nf - 1; f - run + 1 >= first; f--) {
    if (above(f) && above(f - 1) && above(f - 2)) {
      last = f;
      break;
    }
  }
  const pad = 2;
  const s = Math.max(0, (first - pad) * HOP);
  const t = Math.min(pcm.length, (last + pad) * HOP + FRAME_LEN);
  return [s, t];
}

// ---------- features ----------

export interface Features {
  n: number;
  dim: number;
  data: Float32Array;
}

let melBank: Float64Array[] | null = null;
let dctMat: Float64Array[] | null = null;
let hamming: Float64Array | null = null;

function hz2mel(f: number) {
  return 2595 * Math.log10(1 + f / 700);
}
function mel2hz(m: number) {
  return 700 * (10 ** (m / 2595) - 1);
}

function init() {
  if (melBank) return;
  const lo = hz2mel(80);
  const hi = hz2mel(7600);
  const pts: number[] = [];
  for (let i = 0; i < N_MEL + 2; i++) pts.push(mel2hz(lo + ((hi - lo) * i) / (N_MEL + 1)));
  const bins = NFFT / 2 + 1;
  melBank = [];
  for (let m = 0; m < N_MEL; m++) {
    const w = new Float64Array(bins);
    const [a, b, c] = [pts[m], pts[m + 1], pts[m + 2]];
    for (let k = 0; k < bins; k++) {
      const f = (k * SAMPLE_RATE) / NFFT;
      if (f > a && f <= b) w[k] = (f - a) / (b - a);
      else if (f > b && f < c) w[k] = (c - f) / (c - b);
    }
    melBank.push(w);
  }
  // DCT-II rows for c1..c13 (c0 dropped)
  dctMat = [];
  for (let c = 1; c <= N_CEP; c++) {
    const row = new Float64Array(N_MEL);
    for (let m = 0; m < N_MEL; m++) row[m] = Math.cos((Math.PI * c * (m + 0.5)) / N_MEL);
    dctMat.push(row);
  }
  hamming = new Float64Array(FRAME_LEN);
  for (let i = 0; i < FRAME_LEN; i++) hamming[i] = 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (FRAME_LEN - 1));
}

/** Static MFCC c1..c13, one row per frame, CMN applied. Input must already be trimmed. */
export function mfcc(pcm: Float32Array): Float32Array[] {
  init();
  const nf = Math.floor((pcm.length - FRAME_LEN) / HOP) + 1;
  if (nf < 1) return [];
  const pe = new Float64Array(pcm.length);
  pe[0] = pcm[0];
  for (let i = 1; i < pcm.length; i++) pe[i] = pcm[i] - PREEMPH * pcm[i - 1];
  const re = new Float64Array(NFFT);
  const im = new Float64Array(NFFT);
  const bins = NFFT / 2 + 1;
  const pw = new Float64Array(bins);
  const logMel = new Float64Array(N_MEL);
  const out: Float32Array[] = [];
  const mean = new Float64Array(N_CEP);
  for (let f = 0; f < nf; f++) {
    re.fill(0);
    im.fill(0);
    const o = f * HOP;
    for (let i = 0; i < FRAME_LEN; i++) re[i] = pe[o + i] * hamming![i];
    fft(re, im);
    for (let k = 0; k < bins; k++) pw[k] = re[k] * re[k] + im[k] * im[k];
    for (let m = 0; m < N_MEL; m++) {
      const w = melBank![m];
      let s = 0;
      for (let k = 0; k < bins; k++) s += w[k] * pw[k];
      logMel[m] = Math.log(s + 1e-8);
    }
    const c = new Float32Array(N_CEP);
    for (let j = 0; j < N_CEP; j++) {
      const row = dctMat![j];
      let s = 0;
      for (let m = 0; m < N_MEL; m++) s += row[m] * logMel[m];
      c[j] = s;
      mean[j] += s;
    }
    out.push(c);
  }
  for (let j = 0; j < N_CEP; j++) mean[j] /= nf;
  for (const c of out) for (let j = 0; j < N_CEP; j++) c[j] -= mean[j];
  return out;
}

/** Statics + regression deltas, flattened. dim = 2 * 13. */
export function withDeltas(st: Float32Array[]): Features {
  const n = st.length;
  const dim = N_CEP * 2;
  const data = new Float32Array(n * dim);
  let den = 0;
  for (let k = 1; k <= DELTA_N; k++) den += 2 * k * k;
  for (let t = 0; t < n; t++) {
    for (let j = 0; j < N_CEP; j++) {
      data[t * dim + j] = st[t][j];
      let d = 0;
      for (let k = 1; k <= DELTA_N; k++) {
        const a = st[Math.min(n - 1, t + k)][j];
        const b = st[Math.max(0, t - k)][j];
        d += k * (a - b);
      }
      data[t * dim + N_CEP + j] = d / den;
    }
  }
  return { n, dim, data };
}

/** Full pipeline: trim, MFCC, CMN, deltas. Returns null when no usable speech. */
export function extractFeatures(pcm: Float32Array): Features | null {
  const r = trimRange(pcm);
  if (!r) return null;
  const t = pcm.subarray(r[0], r[1]);
  if (t.length < MIN_DUR * SAMPLE_RATE || t.length > MAX_DUR * SAMPLE_RATE) return null;
  const st = mfcc(t);
  if (st.length < 5) return null;
  return withDeltas(st);
}

// ---------- DTW ----------

/**
 * DTW with a Sakoe-Chiba band (|i/n - j/m| <= band, so the band is symmetric
 * in a and b) and symmetric step weights; the cost is divided by (n + m), the
 * weighted path length. Returns Infinity when the band cannot connect them.
 */
export function dtw(a: Features, b: Features, band = DTW_BAND): number {
  const n = a.n;
  const m = b.n;
  const dim = a.dim;
  if (n === 0 || m === 0 || dim !== b.dim) return Infinity;
  if (Math.max(n, m) / Math.min(n, m) > 3) return Infinity;
  const tol = band + 1 / Math.min(n, m);
  let prev = new Float64Array(m).fill(Infinity);
  let cur = new Float64Array(m).fill(Infinity);
  const A = a.data;
  const B = b.data;
  for (let i = 0; i < n; i++) {
    const c = (i + 0.5) / n;
    const jlo = Math.max(0, Math.ceil((c - tol) * m - 0.5));
    const jhi = Math.min(m - 1, Math.floor((c + tol) * m - 0.5));
    cur.fill(Infinity);
    const ao = i * dim;
    for (let j = jlo; j <= jhi; j++) {
      let s = 0;
      const bo = j * dim;
      for (let k = 0; k < dim; k++) {
        const d = A[ao + k] - B[bo + k];
        s += d * d;
      }
      const d = Math.sqrt(s);
      let best: number;
      if (i === 0 && j === 0) best = d;
      else {
        best = Infinity;
        if (i > 0 && j > 0) best = prev[j - 1] + 2 * d;
        if (i > 0 && prev[j] + d < best) best = prev[j] + d;
        if (j > 0 && cur[j - 1] + d < best) best = cur[j - 1] + d;
      }
      cur[j] = best;
    }
    const t = prev;
    prev = cur;
    cur = t;
  }
  const r = prev[m - 1];
  return Number.isFinite(r) ? r / (n + m) : Infinity;
}

// ---------- matcher ----------

export interface MatchResult {
  label: string | null;
  distance: number;
  /** (second-best different label - best) / second-best; 1 if only one label. */
  margin: number;
  confident: boolean;
  ranked: { label: string; distance: number }[];
}

export interface Thresholds {
  maxDistance: number;
  minMargin: number;
}

/** Decision rule on a ranked list; shared with the eval so it can sweep thresholds. */
export function decide(
  ranked: { label: string; distance: number }[],
  th: Thresholds = { maxDistance: MAX_DISTANCE, minMargin: MIN_REL_MARGIN },
): MatchResult {
  if (ranked.length === 0 || !Number.isFinite(ranked[0].distance)) {
    return { label: null, distance: Infinity, margin: 0, confident: false, ranked };
  }
  const best = ranked[0];
  const second = ranked.length > 1 ? ranked[1].distance : Infinity;
  const margin = Number.isFinite(second) ? (second - best.distance) / second : 1;
  const confident = best.distance < th.maxDistance && margin >= th.minMargin;
  return { label: confident ? best.label : null, distance: best.distance, margin, confident, ranked };
}

interface Template {
  label: string;
  f: Features;
}

export class VoiceKey {
  private tpl: Template[] = [];
  thresholds: Thresholds;

  constructor(thresholds: Thresholds = { maxDistance: MAX_DISTANCE, minMargin: MIN_REL_MARGIN }) {
    this.thresholds = thresholds;
  }

  get templateCount(): number {
    return this.tpl.length;
  }

  get labels(): string[] {
    return [...new Set(this.tpl.map((t) => t.label))];
  }

  /** Add a template. Returns false (nothing stored) when no usable speech was found. */
  enrol(label: string, pcm: Float32Array): boolean {
    const f = extractFeatures(pcm);
    if (!f) return false;
    this.tpl.push({ label, f });
    return true;
  }

  clear(): void {
    this.tpl = [];
  }

  /** Rank labels for already-extracted features. */
  rankFeatures(f: Features): { label: string; distance: number }[] {
    const best = new Map<string, number>();
    for (const t of this.tpl) {
      const d = dtw(f, t.f);
      const cur = best.get(t.label);
      if (cur === undefined || d < cur) best.set(t.label, d);
    }
    return [...best].map(([label, distance]) => ({ label, distance })).sort((x, y) => x.distance - y.distance);
  }

  match(pcm: Float32Array): MatchResult {
    const f = extractFeatures(pcm);
    if (!f) return decide([], this.thresholds);
    return decide(this.rankFeatures(f), this.thresholds);
  }

  toJSON() {
    return {
      v: 1,
      thresholds: this.thresholds,
      templates: this.tpl.map((t) => ({
        label: t.label,
        n: t.f.n,
        dim: t.f.dim,
        data: Array.from(t.f.data, (x) => Math.round(x * 1e4) / 1e4),
      })),
    };
  }

  static fromJSON(j: unknown): VoiceKey {
    const o = j as ReturnType<VoiceKey['toJSON']>;
    if (!o || o.v !== 1 || !Array.isArray(o.templates)) throw new Error('bad voicekey json');
    const k = new VoiceKey(o.thresholds ?? undefined);
    for (const t of o.templates) {
      k.tpl.push({ label: t.label, f: { n: t.n, dim: t.dim, data: Float32Array.from(t.data) } });
    }
    return k;
  }
}

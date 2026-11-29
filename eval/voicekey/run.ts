// Evaluation: npx vite-node eval/voicekey/run.ts   (after gen.ts)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import {
  SAMPLE_RATE, fft, ifft, extractFeatures, VoiceKey, decide, MAX_DISTANCE, MIN_REL_MARGIN,
  type Features, type Thresholds,
} from '../../web/src/voicekey';
import { VOICES, KEYS, TAKES, OOV_RATES, type VoiceSpec } from './words';

const here = dirname(fileURLToPath(import.meta.url));
const SNRS = [20, 10, 5];
const ENROL_TAKES = [4, 5]; // two mid-rate takes, like a person saying each word twice
const DEV_TAKES = [0, 2, 6, 9];
const TEST_TAKES = [1, 3, 7, 8];
const REAL = 2; // noise/gain/pad realisations per test take

// ---------- seeded RNG ----------
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type R = () => number;
const gauss = (r: R) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
const uni = (r: R, a: number, b: number) => a + (b - a) * r();
function hash(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

// ---------- audio helpers ----------
function readWav(p: string): Float32Array {
  const b = readFileSync(p);
  let o = 12;
  while (o + 8 <= b.length) {
    const id = b.toString('ascii', o, o + 4);
    const sz = b.readUInt32LE(o + 4);
    if (id === 'data') {
      const n = Math.floor(Math.min(sz, b.length - o - 8) / 2);
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = b.readInt16LE(o + 8 + 2 * i) / 32768;
      return out;
    }
    o += 8 + sz + (sz & 1);
  }
  throw new Error('no data chunk ' + p);
}
function resampleBy(x: Float32Array, f: number): Float32Array {
  // f>1 = faster & higher pitch (shorter)
  const n = Math.floor((x.length - 1) / f);
  const o = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * f, i0 = Math.floor(p), fr = p - i0;
    o[i] = x[i0] * (1 - fr) + x[i0 + 1] * fr;
  }
  return o;
}
const rms = (x: Float32Array, a = 0, b = x.length) => {
  let s = 0;
  for (let i = a; i < b; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, b - a));
};
function convolve(x: Float32Array, h: Float32Array): Float32Array {
  let n = 1;
  while (n < x.length + h.length) n <<= 1;
  const ar = new Float64Array(n), ai = new Float64Array(n), br = new Float64Array(n), bi = new Float64Array(n);
  ar.set(x);
  br.set(h);
  fft(ar, ai);
  fft(br, bi);
  for (let i = 0; i < n; i++) {
    const r = ar[i] * br[i] - ai[i] * bi[i];
    ai[i] = ar[i] * bi[i] + ai[i] * br[i];
    ar[i] = r;
  }
  ifft(ar, ai);
  return Float32Array.from(ar.subarray(0, x.length + h.length - 1));
}
/** Synthetic RIR, far field (about 3 m): weak direct path, exponentially decaying noise tail. */
function makeRir(r: R): Float32Array {
  const rt60 = uni(r, 0.4, 0.6);
  const n = Math.floor(rt60 * SAMPLE_RATE);
  const h = new Float32Array(n);
  const tau = rt60 / 6.9; // amplitude decay: -60 dB at rt60
  let tail = 0;
  const d0 = 40; // 2.5 ms of direct-path delay
  for (let i = d0 + 20; i < n; i++) {
    h[i] = gauss(r) * Math.exp(-(i - d0) / SAMPLE_RATE / tau);
    tail += h[i] * h[i];
  }
  const drr = uni(r, -8, -3); // dB, low as at 3 m
  h[d0] = Math.sqrt(tail) * 10 ** (drr / 20);
  return h;
}
function pinkNoise(n: number, r: R): Float32Array {
  const o = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < n; i++) {
    const w = gauss(r);
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
    o[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
    b6 = w * 0.115926;
  }
  return o;
}

interface Voice {
  spec: VoiceSpec;
  dry: Map<string, Float32Array>; // `${key}_${take}` and `oov${p}_${i}`
  rir: Float32Array;
  babble: Float32Array; // reverbed several-talker babble, unit RMS
}
function loadVoice(spec: VoiceSpec): Voice {
  const dry = new Map<string, Float32Array>();
  for (const k of KEYS) for (let i = 0; i < TAKES; i++) dry.set(`${k}_${i}`, readWav(join(here, 'audio', spec.id, `${k}_${i}.wav`)));
  spec.oov.forEach((_, p) => OOV_RATES.forEach((__, i) => dry.set(`oov${p}_${i}`, readWav(join(here, 'audio', spec.id, `oov${p}_${i}.wav`)))));
  const r = rng(hash(spec.id));
  const rir = makeRir(r);
  // babble: sum of 5 talkers, each a chain of random in-vocab takes at random offsets
  const len = 6 * SAMPLE_RATE;
  const b = new Float32Array(len);
  const pool = [...dry.entries()].filter(([k]) => !k.startsWith('oov')).map(([, v]) => v);
  for (let t = 0; t < 5; t++) {
    let pos = Math.floor(r() * 8000);
    while (pos < len) {
      const w = pool[Math.floor(r() * pool.length)];
      for (let i = 0; i < w.length && pos + i < len; i++) b[pos + i] += w[i];
      pos += w.length + Math.floor(uni(r, 0.05, 0.4) * SAMPLE_RATE);
    }
  }
  const bb = convolve(b, rir).subarray(0, len);
  const g = 1 / rms(bb);
  return { spec, dry, rir, babble: bb.map((x) => x * g) };
}

function noiseMix(v: Voice, n: number, r: R): Float32Array {
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = gauss(r);
  const p = pinkNoise(n, r);
  const gp = 1 / rms(p);
  const off = Math.floor(r() * (v.babble.length - n));
  const o = new Float32Array(n);
  const [a, b, c] = [Math.sqrt(0.3), Math.sqrt(0.3), Math.sqrt(0.4)];
  for (let i = 0; i < n; i++) o[i] = a * w[i] + b * p[i] * gp + c * v.babble[off + i];
  return o;
}

/** Variation + far field + noise. `dry` is a TTS take. */
function render(v: Voice, dry: Float32Array, snr: number, r: R): Float32Array {
  const sp = resampleBy(dry, uni(r, 0.94, 1.06));
  const g = uni(r, 0.2, 1) / Math.max(1e-6, Math.max(...sp.map(Math.abs)));
  const lead = Math.floor(uni(r, 0.2, 0.8) * SAMPLE_RATE);
  const trail = Math.floor(uni(r, 0.2, 0.8) * SAMPLE_RATE);
  const x = new Float32Array(lead + sp.length + trail);
  for (let i = 0; i < sp.length; i++) x[lead + i] = sp[i] * g;
  const y = convolve(x, v.rir).subarray(0, x.length);
  const sig = rms(y, lead, lead + sp.length);
  const nz = noiseMix(v, y.length, r);
  const gn = sig / 10 ** (snr / 20);
  const out = new Float32Array(y.length);
  for (let i = 0; i < y.length; i++) out[i] = y[i] + nz[i] * gn;
  return out;
}
/** Non-speech: cough-like bursts at `snr` over noise, or silence + noise. */
function renderNonSpeech(v: Voice, kind: 'cough' | 'silence', snr: number, r: R): Float32Array {
  const n = Math.floor(uni(r, 1.0, 1.6) * SAMPLE_RATE);
  const x = new Float32Array(n);
  if (kind === 'cough') {
    const nb = 1 + Math.floor(r() * 2);
    for (let b = 0; b < nb; b++) {
      const st = Math.floor(uni(r, 0.1, 0.5) * SAMPLE_RATE) + b * Math.floor(0.3 * SAMPLE_RATE);
      const dur = Math.floor(uni(r, 0.08, 0.25) * SAMPLE_RATE);
      let lp = 0;
      for (let i = 0; i < dur && st + i < n; i++) {
        lp = 0.6 * lp + gauss(r);
        x[st + i] += lp * Math.exp(-i / (dur * 0.35)) * Math.min(1, i / 80);
      }
    }
  }
  const y = kind === 'cough' ? convolve(x, v.rir).subarray(0, n) : x;
  const sig = kind === 'cough' ? Math.max(rms(y), 1e-6) : 0.05;
  const nz = noiseMix(v, n, r);
  const gn = kind === 'cough' ? sig / 10 ** (snr / 20) : sig / 10 ** (snr / 20) * 0.2;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = y[i] + nz[i] * gn;
  return out;
}

// ---------- evaluation data ----------
interface Item {
  lang: string; voice: string; snr: number; truth: string | null; // null = OOV
  oovKind?: string; split: 'dev' | 'test';
  ranked: { label: string; distance: number }[];
}

function run(): { items: Item[]; keys: Map<string, VoiceKey>; voices: Voice[] } {
  const items: Item[] = [];
  const keys = new Map<string, VoiceKey>();
  const voices = VOICES.map(loadVoice);
  for (const v of voices) {
    const id = v.spec.id;
    const vk = new VoiceKey();
    const re = rng(hash(id + 'enrol'));
    for (const k of KEYS) for (const t of ENROL_TAKES) {
      if (!vk.enrol(k, render(v, v.dry.get(`${k}_${t}`)!, 20, re))) console.warn('enrol failed', id, k, t);
    }
    keys.set(id, vk);
    const rt = rng(hash(id + 'test'));
    const push = (pcm: Float32Array, snr: number, truth: string | null, split: 'dev' | 'test', oovKind?: string) => {
      const f = extractFeatures(pcm);
      const ranked = f ? vk.rankFeatures(f) : [];
      items.push({ lang: v.spec.lang, voice: id, snr, truth, split, oovKind, ranked });
    };
    for (const snr of SNRS) {
      for (const [split, takes] of [['dev', DEV_TAKES], ['test', TEST_TAKES]] as const) {
        for (const k of KEYS) for (const t of takes) for (let q = 0; q < REAL; q++) push(render(v, v.dry.get(`${k}_${t}`)!, snr, rt), snr, k, split);
      }
      // OOV: spoken phrases (even index -> dev, odd -> test), cough, silence+noise
      let idx = 0;
      v.spec.oov.forEach((_, p) => OOV_RATES.forEach((__, i) => {
        for (let q = 0; q < 2; q++) push(render(v, v.dry.get(`oov${p}_${i}`)!, snr, rt), snr, null, idx++ % 2 ? 'test' : 'dev', 'phrase');
      }));
      for (let q = 0; q < 8; q++) push(renderNonSpeech(v, 'cough', snr, rt), snr, null, q % 2 ? 'test' : 'dev', 'cough');
      for (let q = 0; q < 8; q++) push(renderNonSpeech(v, 'silence', snr, rt), snr, null, q % 2 ? 'test' : 'dev', 'silence');
    }
  }
  return { items, keys, voices };
}

// ---------- scoring ----------
interface Score { n: number; correct: number; reask: number; wrong: number; oovN: number; oovAccept: number }
function score(items: Item[], th: Thresholds): Score {
  const s: Score = { n: 0, correct: 0, reask: 0, wrong: 0, oovN: 0, oovAccept: 0 };
  for (const it of items) {
    const m = decide(it.ranked, th);
    if (it.truth === null) { s.oovN++; if (m.confident) s.oovAccept++; continue; }
    s.n++;
    if (!m.confident) s.reask++;
    else if (m.label === it.truth) s.correct++;
    else s.wrong++;
  }
  return s;
}
const pct = (a: number, b: number) => (b ? (100 * a) / b : 0);

function tune(dev: Item[]): Thresholds & { objective: number } {
  const ds = dev.flatMap((i) => (i.ranked[0] && Number.isFinite(i.ranked[0].distance) ? [i.ranked[0].distance] : [])).sort((a, b) => a - b);
  const cand: number[] = [];
  for (let q = 0.3; q <= 1.0001; q += 0.01) cand.push(ds[Math.min(ds.length - 1, Math.floor(q * (ds.length - 1)))]);
  let best = { maxDistance: MAX_DISTANCE, minMargin: MIN_REL_MARGIN, objective: -Infinity };
  for (const d of [...new Set(cand)]) for (let m = 0; m <= 0.5001; m += 0.01) {
    const s = score(dev, { maxDistance: d + 1e-9, minMargin: m });
    const J = pct(s.correct, s.n) - 20 * Math.max(0, pct(s.wrong, s.n) - 1) - 20 * Math.max(0, pct(s.oovAccept, s.oovN) - 3);
    if (J > best.objective) best = { maxDistance: Math.round((d + 1e-9) * 100) / 100, minMargin: Math.round(m * 100) / 100, objective: J };
  }
  return best;
}

// ---------- main ----------
const { items, keys, voices } = run();
const dev = items.filter((i) => i.split === 'dev');
const test = items.filter((i) => i.split === 'test');
const tuned = tune(dev);
const TH: Thresholds = { maxDistance: tuned.maxDistance, minMargin: tuned.minMargin };
console.log('tuned thresholds (dev):', TH, 'objective', tuned.objective.toFixed(1));
console.log('constants in voicekey.ts:', { MAX_DISTANCE, MIN_REL_MARGIN });

const langs = [...new Set(VOICES.map((v) => v.lang))];
type Row = { lang: string; snr: number; n: number; correct: number; reask: number; wrong: number; accAmongConfident: number };
function table(set: Item[]): Row[] {
  const rows: Row[] = [];
  for (const lang of [...langs, 'ALL']) for (const snr of SNRS) {
    const s = score(set.filter((i) => (lang === 'ALL' || i.lang === lang) && i.snr === snr && i.truth !== null), TH);
    rows.push({ lang, snr, n: s.n, correct: pct(s.correct, s.n), reask: pct(s.reask, s.n), wrong: pct(s.wrong, s.n), accAmongConfident: pct(s.correct, s.correct + s.wrong) });
  }
  return rows;
}
const testRows = table(test);
const devRows = table(dev);

function confusion(set: Item[], snr: number) {
  const labels = [...KEYS, 'none'];
  const m: Record<string, Record<string, number>> = {};
  for (const k of KEYS) { m[k] = {}; for (const l of labels) m[k][l] = 0; }
  for (const it of set) if (it.snr === snr && it.truth) m[it.truth][decide(it.ranked, TH).label ?? 'none']++;
  return m;
}

const oov: Record<string, Record<string, { n: number; accepted: number }>> = {};
for (const snr of SNRS) {
  oov[snr] = {};
  for (const kind of ['phrase', 'cough', 'silence', 'all']) {
    const sub = test.filter((i) => i.snr === snr && i.truth === null && (kind === 'all' || i.oovKind === kind));
    oov[snr][kind] = { n: sub.length, accepted: sub.filter((i) => decide(i.ranked, TH).confident).length };
  }
}

// timing: 1-s utterance vs 10 templates (includes trim + MFCC + DTW)
const tv = voices[0];
const vk = keys.get(tv.spec.id)!;
const utt = (() => {
  const x = new Float32Array(SAMPLE_RATE * 1.0);
  const w = tv.dry.get('up_4')!;
  const seg = w.subarray(0, Math.min(w.length, 9000));
  x.set(seg, 3500);
  return x;
})();
for (let i = 0; i < 20; i++) vk.match(utt);
const N = 200;
const t0 = performance.now();
for (let i = 0; i < N; i++) vk.match(utt);
const msPerMatch = (performance.now() - t0) / N;
const tplCount = vk.templateCount;
console.log(`timing: ${msPerMatch.toFixed(2)} ms/match, ${tplCount} templates`);

// kill rule at 10 dB, held-out, pooled
const r10 = testRows.find((r) => r.lang === 'ALL' && r.snr === 10)!;
const wrongAll = pct(...(() => { const s = score(test.filter((i) => i.truth !== null), TH); return [s.wrong, s.n] as [number, number]; })());
const kill = {
  correctAt10: r10.correct, wrongAt10: r10.wrong, wrongPooledAllSnr: wrongAll,
  pass: r10.correct >= 90 && r10.wrong <= 3 && wrongAll <= 3,
};
const perLang10 = testRows.filter((r) => r.snr === 10 && r.lang !== 'ALL');
const perLangFail = perLang10.filter((r) => r.correct < 90 || r.wrong > 3).map((r) => r.lang);

writeFileSync(join(here, 'results.json'), JSON.stringify({
  note: 'Thresholds tuned on dev takes; headline numbers are held-out test takes. Synthetic TTS voices: upper bound.',
  thresholds: TH, tuneObjective: tuned.objective, voicekeyConstants: { MAX_DISTANCE, MIN_REL_MARGIN },
  counts: { dev: dev.length, test: test.length }, test: testRows, dev: devRows,
  confusion: Object.fromEntries(SNRS.map((s) => [s, confusion(test, s)])), oov,
  timing: { msPerMatch, templates: tplCount, utteranceSeconds: 1 }, killRule: { ...kill, perLanguageFailingAt10dB: perLangFail },
}, null, 2));

const f = (x: number) => x.toFixed(1);
let md = `# voicekey results\n\nGenerated by \`npx vite-node eval/voicekey/run.ts\` (seeded, reproducible).\n\n`;
md += `**Thresholds were tuned on the dev half of the takes; every number below is the held-out half.**\n\n`;
md += `Chosen thresholds: maxDistance = ${TH.maxDistance}, minMargin = ${TH.minMargin} (dev objective = maximise correct% subject to soft caps wrong-confident <= 1% and OOV-accept <= 3%, penalty 20x per point over, pooled over 20/10/5 dB). voicekey.ts constants: ${MAX_DISTANCE} / ${MIN_REL_MARGIN}.\n\n`;
md += `## Held-out results (percent of attempts)\n\n| Language | SNR | n | correct | re-ask | wrong-confident | accuracy among confident |\n|---|---|---|---|---|---|---|\n`;
for (const r of testRows) md += `| ${r.lang} | ${r.snr} dB | ${r.n} | ${f(r.correct)} | ${f(r.reask)} | ${f(r.wrong)} | ${f(r.accAmongConfident)} |\n`;
md += `\n(en = two voices pooled, Rishi and Tara.)\n\n## Confusion matrices (held-out, all languages; rows = spoken, columns = answer)\n`;
for (const snr of SNRS) {
  const c = confusion(test, snr);
  md += `\n### ${snr} dB\n\n| spoken \\ heard | ${[...KEYS, 'none (re-ask)'].join(' | ')} |\n|---|${[...KEYS, 'x'].map(() => '---').join('|')}|\n`;
  for (const k of KEYS) md += `| ${k} | ${[...KEYS, 'none'].map((l) => c[k][l]).join(' | ')} |\n`;
}
md += `\n## Out-of-vocabulary false accepts (held-out; non-null confident answer)\n\n| SNR | other phrases | cough-like burst | silence + noise | all |\n|---|---|---|---|---|\n`;
for (const snr of SNRS) md += `| ${snr} dB | ${['phrase', 'cough', 'silence', 'all'].map((k) => `${oov[snr][k].accepted}/${oov[snr][k].n} (${f(pct(oov[snr][k].accepted, oov[snr][k].n))}%)`).join(' | ')} |\n`;
md += `\n## Timing\n\n${msPerMatch.toFixed(2)} ms per match (trim + MFCC + DTW) for a 1-s utterance against ${tplCount} templates, Node ${process.version} on this Mac.\n`;
md += `\n## Kill rule (confident-and-correct at 10 dB >= 90%, wrong-and-confident <= 3%)\n\n- pooled 10 dB: correct ${f(r10.correct)}%, wrong-confident ${f(r10.wrong)}%, re-ask ${f(r10.reask)}%\n- wrong-confident pooled over all three SNRs: ${f(wrongAll)}%\n- languages failing at 10 dB: ${perLangFail.join(', ') || 'none'}\n- **${kill.pass && !perLangFail.length ? 'PASS on synthetic data' : 'FAIL: ship as experimental, off by default'}**\n`;
md += `\n## Method\n\n- Speech: macOS \`say\` voices (Rishi, Tara: en_IN; Vani: ta; Lekha: hi; Soumya: kn; Geeta: te), 5 answers, ${TAKES} takes each at 140-220 wpm, 16 kHz mono.\n- Per rendered utterance: random speed/pitch resample +-6%, random gain, 0.2-0.8 s leading and trailing digital silence, far-field via a per-voice synthetic RIR (exponentially decaying noise, RT60 0.4-0.6 s, direct-to-reverb -3 to -8 dB), then noise at a target SNR measured on the speech span: 30% white + 30% pink + 40% babble (5 talkers made of other takes, reverberated), seeded RNG.\n- Protocol: per voice, enrol 2 takes per word (takes 4 and 5, rendered at 20 dB), test on the other takes (dev: ${DEV_TAKES.join(',')}; held-out: ${TEST_TAKES.join(',')}), ${REAL} noise realisations each, SNR 20/10/5 dB. Same RIR for enrol and test (person stays where they stand).\n- OOV: 4 other phrases per voice x 3 rates x 2 realisations, 8 cough-like bursts, 8 silence+noise clips per SNR. Split dev/held-out alternately.\n- Matcher: trim, MFCC c1-c13 + deltas, per-utterance CMN, DTW (Sakoe-Chiba band 0.25), label = min over its templates; confident only if best < maxDistance and relative margin to the best different label >= minMargin.\n\n## Caveats\n\n- TTS voices are far more consistent than real people (same speaker, same prosody, no hesitations, no mic colouring). Treat all numbers as an upper bound; real recordings (several people, phones at 2-3 m, real rooms and babble) are needed before trusting any threshold.\n- Take-to-take variation here is rate and +-6% pitch only; real repeat-to-repeat variation (stress, loudness, sentence-final intonation) is larger.\n- Some Indian-language words are short or similar (e.g. Telugu/Kannada pairs); OOV phrases here are different words, not near-miss mispronunciations.\n- Counts are modest (see n); a 3% rate is only a few items.\n- Babble is made from the same voice, so it is a hard, speaker-like interferer; a real crowd would be different.\n- Synthetic cough/silence are crude. Trim returns nothing for stationary noise, which is why silence+noise is rejected so reliably.\n`;
writeFileSync(join(here, 'RESULTS.md'), md);
console.log(md.split('## Confusion')[0]);

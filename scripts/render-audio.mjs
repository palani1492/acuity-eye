// Pre-renders the spoken prompts with Sarvam Bulbul v3, so the app speaks Tamil, Hindi and Kannada even on
// phones that have no voice for them. Output: web/public/audio/<lang>/<copyKey>.mp3, scripts/audio-manifest.json
// (text hash per clip) and web/src/data/clip-index.json (the app plays only clips listed there with the current text).
//
//   node scripts/render-audio.mjs --dry-run     lists missing + stale clips and the character count; no key, no API call
//   SARVAM_API_KEY=... node scripts/render-audio.mjs --missing    renders only missing + stale clips (same as --yes)
//   --langs ta,en    only these languages (default: en, ta, hi, kn)
//   --budget 60      stop if the cost would pass this many rupees (default 60)
//   (no flag = dry run)
//
// Needs SARVAM_API_KEY in the environment and ffmpeg on PATH. The running app never needs the key.
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { LANGS, MANIFEST, SPOKEN, clipFile, plan as makePlan, sha, writeIndex } from './audio-lib.mjs';

const args = process.argv.slice(2);
const dry = args.includes('--dry-run');
const yes = !dry && (args.includes('--yes') || args.includes('--missing'));
const budget = Number(args[args.indexOf('--budget') + 1]) || 60;
const RUPEES_PER_CHAR = 30 / 10_000; // Bulbul v3: Rs 30 per 10k characters
const langsArg = args.includes('--langs') ? args[args.indexOf('--langs') + 1] : '';
const ORDER = langsArg ? langsArg.split(',').map((l) => l.trim()) : LANGS;
const SPEAKER = 'priya'; // the voice of every existing clip: keep it, or the app changes voice mid-session
const out = clipFile;
const hash = sha;
const manifestPath = MANIFEST;
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};

const plan = [];
let spent = 0;
for (const lang of ORDER) {
  const jobs = makePlan(manifest, [lang]);
  if (!jobs.length) continue;
  const chars = jobs.reduce((n, j) => n + j.text.length, 0);
  console.log(`${lang}: ${jobs.length} clips (${jobs.filter((j) => j.state === 'missing').length} missing, ${jobs.filter((j) => j.state === 'stale').length} stale), ${chars} chars, Rs ${(chars * RUPEES_PER_CHAR).toFixed(2)}`);
  if (dry) for (const j of jobs) console.log(`   ${j.state.padEnd(7)} ${j.id} (${j.text.length})`);
  if (spent + chars * RUPEES_PER_CHAR > budget) {
    console.log(`Over budget, not rendered: ${lang} (${chars} chars)`);
    continue;
  }
  spent += chars * RUPEES_PER_CHAR;
  plan.push(...jobs);
}
const totalChars = plan.reduce((n, j) => n + j.text.length, 0);
console.log(`Total: ${plan.length} clips, ${totalChars} characters, Rs ${spent.toFixed(2)} of Rs ${budget} budget (${SPOKEN.length} spoken keys)`);
if (!yes) {
  console.log(dry ? 'Dry run: nothing rendered.' : 'Dry run. Add --missing to render.');
  process.exit(0);
}
if (!plan.length) {
  writeIndex(manifest);
  console.log('Nothing to render.');
  process.exit(0);
}
const key = process.env.SARVAM_API_KEY;
if (!key) {
  console.error('key not set: SARVAM_API_KEY=... node scripts/render-audio.mjs --missing');
  process.exit(1);
}

const tmp = path.join(os.tmpdir(), 'eye-check-tts');
mkdirSync(tmp, { recursive: true });

async function render(job) {
  const res = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: { 'api-subscription-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: job.text,
      target_language_code: `${job.lang}-IN`,
      model: 'bulbul:v3',
      speaker: SPEAKER,
      pace: 0.92,
      speech_sample_rate: 24000,
    }),
  });
  if (!res.ok) throw new Error(`${job.lang}/${job.id}: ${res.status} ${(await res.text()).slice(0, 200)}`);
  const { audios } = await res.json();
  const wav = path.join(tmp, `${job.lang}-${job.id}.wav`);
  writeFileSync(wav, Buffer.concat(audios.map((a) => Buffer.from(a, 'base64'))));
  mkdirSync(path.dirname(out(job.lang, job.id)), { recursive: true });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-ar', '22050', '-b:a', '32k', out(job.lang, job.id)]);
  rmSync(wav);
  manifest[`${job.lang}/${job.id}`] = hash(job.text);
  console.log('ok', job.lang, job.id);
}

let failed = 0;
const queue = [...plan];
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      try {
        await render(job);
      } catch (e) {
        failed++;
        console.error('FAIL', e.message);
        if (/40[13]/.test(e.message)) {
          writeFileSync(manifestPath, JSON.stringify(Object.fromEntries(Object.entries(manifest).sort()), null, 1) + '\n');
          writeIndex(manifest);
          process.exit(1); // bad key or out of credit: stop at once
        }
      }
    }
  }),
);
writeFileSync(manifestPath, JSON.stringify(Object.fromEntries(Object.entries(manifest).sort()), null, 1) + '\n');
writeIndex(manifest);
console.log(failed ? `${failed} clips failed` : 'All clips rendered');

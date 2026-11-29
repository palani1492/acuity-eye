// Pre-renders the spoken prompts with Sarvam Bulbul v3, so the app speaks Tamil, Hindi and Kannada even on
// phones that have no voice for them. Output: web/public/audio/<lang>/<copyKey>.mp3, plus scripts/audio-manifest.json
// (text hash per clip: a clip whose copy text changed is rendered again).
//
//   npm run render-audio            dry run: prints characters and cost, calls nothing
//   npm run render-audio -- --yes   renders, within --budget rupees (default 60)
//   --langs ta,en                   only these languages (default: en, ta, hi, kn)
//
// Needs SARVAM_API_KEY in the environment and ffmpeg on PATH. The running app never needs the key.
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import os from 'node:os';

const args = process.argv.slice(2);
const yes = args.includes('--yes');
const budget = Number(args[args.indexOf('--budget') + 1]) || 60;
const RUPEES_PER_CHAR = 30 / 10_000; // Bulbul v3: ₹30 per 10k characters
const langsArg = args.includes('--langs') ? args[args.indexOf('--langs') + 1] : '';
const ORDER = langsArg ? langsArg.split(',').map((l) => l.trim()) : ['en', 'ta', 'hi', 'kn'];
const SPEAKER = 'priya';

// Copy keys the app speaks (main.ts: say(), talk(), intro, result headline): scripts/spoken-keys.json.
// Keep in step with main.ts; tests/audio.test.ts checks each exists, has no {placeholders} and has a current clip.
const SPOKEN = JSON.parse(readFileSync('scripts/spoken-keys.json', 'utf8'));

const ROOT = 'web/public/audio';
const out = (lang, id) => path.join(ROOT, lang, `${id}.mp3`);
const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 10);
const COPY = JSON.parse(readFileSync('web/src/data/copy.json', 'utf8'));
const manifestPath = 'scripts/audio-manifest.json';
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};

const plan = [];
let spent = 0;
for (const lang of ORDER) {
  const jobs = [];
  for (const id of SPOKEN) {
    const text = COPY[id]?.[lang];
    if (!text) continue;
    if (existsSync(out(lang, id)) && manifest[`${lang}/${id}`] === hash(text)) continue;
    jobs.push({ lang, id, text });
  }
  if (!jobs.length) continue;
  const chars = jobs.reduce((n, j) => n + j.text.length, 0);
  if (spent + chars * RUPEES_PER_CHAR > budget) {
    console.log(`Over budget, not rendered: ${lang} (${chars} chars)`);
    continue;
  }
  spent += chars * RUPEES_PER_CHAR;
  plan.push(...jobs);
  console.log(`${lang}: ${jobs.length} clips, ${chars} chars, ₹${(chars * RUPEES_PER_CHAR).toFixed(2)}`);
}
console.log(`Total: ${plan.length} clips, ₹${spent.toFixed(2)} of ₹${budget} budget`);
if (!yes) {
  console.log('Dry run. Add --yes to render.');
  process.exit(0);
}
const key = process.env.SARVAM_API_KEY;
if (!key) {
  console.error('key not set: SARVAM_API_KEY=... npm run render-audio -- --yes');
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
          writeFileSync(manifestPath, JSON.stringify(manifest, null, 1) + '\n');
          process.exit(1); // bad key or out of credit: stop at once
        }
      }
    }
  }),
);
writeFileSync(manifestPath, JSON.stringify(Object.fromEntries(Object.entries(manifest).sort()), null, 1) + '\n');
console.log(failed ? `${failed} clips failed` : 'All clips rendered');

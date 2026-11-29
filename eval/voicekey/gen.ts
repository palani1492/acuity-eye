// Generate TTS audio: npx vite-node eval/voicekey/gen.ts  (uses `say -o`, never plays audio)
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { VOICES, KEYS, RATES, OOV_RATES } from './words';

const root = join(dirname(fileURLToPath(import.meta.url)), 'audio');

function say(voice: string, rate: number, text: string, out: string) {
  if (existsSync(out)) return;
  execFileSync('say', ['-v', voice, '-r', String(rate), '--data-format=LEI16@16000', '-o', out, text], { stdio: 'pipe' });
}

for (const v of VOICES) {
  const dir = join(root, v.id);
  mkdirSync(dir, { recursive: true });
  for (const k of KEYS) RATES.forEach((r, i) => say(v.voice, r, v.words[k], join(dir, `${k}_${i}.wav`)));
  v.oov.forEach((t, p) => OOV_RATES.forEach((r, i) => say(v.voice, r, t, join(dir, `oov${p}_${i}.wav`))));
  console.log('done', v.id);
}

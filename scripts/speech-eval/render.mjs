// Renders every sealed case to audio with macOS `say -o` (never plays sound).
// Scratch wav (16 kHz mono) -> SCRATCH/wav; small m4a -> eval/speech/audio/<lang>/. Writes SCRATCH/manifest.json.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const root = join(import.meta.dirname, '..', '..');
// Usage: node render.mjs [dev]. "dev" renders eval/dev (commands + questions only) into eval/speech-dev/ and SCRATCH/dev.
const SET = process.argv[2] === 'dev' ? 'dev' : 'sealed';
const KINDS = SET === 'dev' ? ['questions', 'commands'] : ['emergency', 'questions', 'commands'];
const OUT = SET === 'dev' ? 'eval/speech-dev' : 'eval/speech';
const scratch = join(process.env.SPEECH_SCRATCH || '/tmp/acuity-speech', SET === 'dev' ? 'dev' : '');
const VOICE = { ta: 'Vani', hi: 'Lekha', te: 'Geeta', kn: 'Soumya', bn: 'Piya', en: 'Rishi' };
const ROM = ['Aman', 'Tara'];
mkdirSync(join(scratch, 'wav'), { recursive: true });
mkdirSync(join(scratch, 'aiff'), { recursive: true });
const manifest = [];
let rom = 0;
for (const f of readdirSync(join(root, 'eval', SET)).filter((x) => x.endsWith('.json')).sort()) {
  const s = JSON.parse(readFileSync(join(root, 'eval', SET, f), 'utf8'));
  mkdirSync(join(root, OUT, 'audio', s.lang), { recursive: true });
  for (const kind of KINDS) {
    s[kind].forEach((c, i) => {
      const id = `${s.lang}-${kind}-${String(i).padStart(2, '0')}`;
      const voice = c.style === 'romanised' ? ROM[rom++ % 2] : VOICE[s.lang];
      const aiff = join(scratch, 'aiff', id + '.aiff');
      const wav = join(scratch, 'wav', id + '.wav');
      const m4a = join(root, OUT, 'audio', s.lang, id + '.m4a');
      if (!existsSync(m4a)) {
        execFileSync('say', ['-v', voice, '-o', aiff, '--', c.text]);
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', aiff, '-ar', '16000', '-ac', '1', wav]);
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', aiff, '-ac', '1', '-ar', '16000', '-c:a', 'aac', '-b:a', '24k', m4a]);
      }
      manifest.push({ id, lang: s.lang, kind, index: i, voice, style: c.style ?? null, text: c.text, wav, m4a });
    });
  }
}
writeFileSync(join(scratch, 'manifest.json'), JSON.stringify(manifest, null, 1));
console.log(manifest.length, 'clips');

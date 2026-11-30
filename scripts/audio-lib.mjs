// Shared by render-audio.mjs and the tests: which spoken clips are missing or stale, and the runtime clip index.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

export const LANGS = ['en', 'ta', 'hi', 'kn'];
export const ROOT = 'web/public/audio';
export const MANIFEST = 'scripts/audio-manifest.json';
export const INDEX = 'web/src/data/clip-index.json';
const readJson = (p, d) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : d);

/** Copy keys the app speaks. spoken-keys.json: clips committed. spoken-keys-new.json: spoken but not yet rendered (needs the key). */
export const SPOKEN_BASE = readJson('scripts/spoken-keys.json', []);
export const SPOKEN_NEW = readJson('scripts/spoken-keys-new.json', []);
export const SPOKEN = [...SPOKEN_BASE, ...SPOKEN_NEW];
export const COPY = readJson('web/src/data/copy.json', {});
export const clipFile = (lang, id) => path.join(ROOT, lang, `${id}.mp3`);
export const sha = (s) => createHash('sha1').update(s).digest('hex').slice(0, 10);
/** Same function as web/src/clip-hash.ts (tests check the index with that one). */
export function fnv(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}

/** state per lang/key: 'ok' | 'missing' (no file) | 'stale' (file there, but not recorded from the current text). */
export function status(manifest, lang, id) {
  const text = COPY[id]?.[lang];
  if (!text) return { state: 'notext', text: '' };
  if (!existsSync(clipFile(lang, id))) return { state: 'missing', text };
  if (manifest[`${lang}/${id}`] !== sha(text)) return { state: 'stale', text };
  return { state: 'ok', text };
}

export function plan(manifest, langs = LANGS) {
  const jobs = [];
  for (const lang of langs)
    for (const id of SPOKEN) {
      const s = status(manifest, lang, id);
      if (s.state === 'missing' || s.state === 'stale') jobs.push({ lang, id, text: s.text, state: s.state });
    }
  return jobs;
}

/** Clips whose text still matches the screen. The app plays a clip only if it is listed here with the current text hash. */
export function buildIndex(manifest) {
  const out = {};
  for (const lang of LANGS)
    for (const id of Object.keys(COPY)) {
      if (!existsSync(clipFile(lang, id))) continue;
      const text = COPY[id]?.[lang];
      if (text && manifest[`${lang}/${id}`] === sha(text)) out[`${lang}/${id}`] = fnv(text);
    }
  return Object.fromEntries(Object.entries(out).sort());
}
export const writeIndex = (manifest) => writeFileSync(INDEX, JSON.stringify(buildIndex(manifest), null, 1) + '\n');

import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import copy from '../web/src/data/copy.json';
const SPOKEN = JSON.parse(readFileSync('scripts/spoken-keys.json', 'utf8')) as string[];
const SPOKEN_NEW = JSON.parse(readFileSync('scripts/spoken-keys-new.json', 'utf8')) as string[];
import clipIndex from '../web/src/data/clip-index.json';
import { clipHash, clipIsCurrent } from '../web/src/clip-hash';

const manifest = JSON.parse(readFileSync('scripts/audio-manifest.json', 'utf8')) as Record<string, string>;
const C = copy as Record<string, Record<string, string>>;

describe('recorded clips', () => {
  it('every spoken key exists and has no {placeholder} (a clip cannot say a name)', () => {
    for (const k of SPOKEN) {
      expect(C[k], k).toBeTruthy();
      for (const text of Object.values(C[k])) expect(text, k).not.toMatch(/\{/);
    }
  });
  it('a clip exists for every spoken key in en/ta/hi/kn and matches the current text', () => {
    for (const lang of ['en', 'ta', 'hi', 'kn'])
      for (const k of SPOKEN) {
        expect(existsSync(`web/public/audio/${lang}/${k}.mp3`), `${lang}/${k}`).toBe(true);
        const h = createHash('sha1').update(C[k][lang]).digest('hex').slice(0, 10);
        expect(manifest[`${lang}/${k}`], `${lang}/${k} text changed: npm run render-audio -- --yes`).toBe(h);
      }
  });
  it('keys waiting for a render (spoken-keys-new.json) have copy, no placeholder, and are not stale', () => {
    for (const k of SPOKEN_NEW)
      for (const lang of ['en', 'ta', 'hi', 'kn']) {
        expect(C[k]?.[lang], `${lang}/${k}`).toBeTruthy();
        expect(C[k][lang]).not.toMatch(/\{/);
        if (existsSync(`web/public/audio/${lang}/${k}.mp3`)) {
          const h = createHash('sha1').update(C[k][lang]).digest('hex').slice(0, 10);
          expect(manifest[`${lang}/${k}`], `${lang}/${k} stale`).toBe(h);
        }
      }
  });
  it('clip-index.json lists exactly the clips that are current (npm run clip-index)', () => {
    const want: Record<string, string> = {};
    for (const lang of ['en', 'ta', 'hi', 'kn'])
      for (const k of Object.keys(C)) {
        if (!existsSync(`web/public/audio/${lang}/${k}.mp3`) || !C[k][lang]) continue;
        const h = createHash('sha1').update(C[k][lang]).digest('hex').slice(0, 10);
        if (manifest[`${lang}/${k}`] === h) want[`${lang}/${k}`] = clipHash(C[k][lang]);
      }
    expect(clipIndex).toEqual(want);
  });
  it('the app plays a clip only for the exact text it was recorded from', () => {
    expect(clipIsCurrent('en', 'eye.how', C['eye.how'].en)).toBe(true);
    expect(clipIsCurrent('en', 'eye.how', C['eye.how'].en + ' now')).toBe(false); // copy edited after recording
    expect(clipIsCurrent('en', 'go.stepBack', 'Walk back to your mark, 3 m away.')).toBe(false); // no clip
  });
});

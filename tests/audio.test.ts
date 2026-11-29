import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import copy from '../web/src/data/copy.json';
const SPOKEN = JSON.parse(readFileSync('scripts/spoken-keys.json', 'utf8')) as string[];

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
});

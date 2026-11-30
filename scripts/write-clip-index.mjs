// Rewrites web/src/data/clip-index.json from the manifest and copy.json (no API key needed). render-audio.mjs does this too.
import { readFileSync } from 'node:fs';
import { MANIFEST, writeIndex } from './audio-lib.mjs';
writeIndex(JSON.parse(readFileSync(MANIFEST, 'utf8')));

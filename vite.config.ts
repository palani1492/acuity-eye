import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Fills the BUILD manifest in dist/sw.js: every built file in /assets (precached at install) and the recorded
 * clips per language (cached for the user's language only). The cache name carries a hash of the file list,
 * so a new build replaces the old cache.
 */
function swManifest(): Plugin {
  return {
    name: 'nazar-sw-manifest',
    apply: 'build',
    closeBundle() {
      const dist = join(import.meta.dirname, 'dist');
      const swPath = join(dist, 'sw.js');
      if (!existsSync(swPath)) return;
      const assets = readdirSync(join(dist, 'assets')).sort().map((f) => `/assets/${f}`);
      const audio: Record<string, string[]> = {};
      const audioDir = join(dist, 'audio');
      if (existsSync(audioDir)) {
        for (const lang of readdirSync(audioDir).sort()) {
          audio[lang] = readdirSync(join(audioDir, lang)).sort().map((f) => `/audio/${lang}/${f}`);
        }
      }
      const version = createHash('sha256').update(JSON.stringify(assets)).digest('hex').slice(0, 10);
      const sw = readFileSync(swPath, 'utf8').replace(
        /\/\*BUILD_MANIFEST\*\/ \{[^\n]*\};/,
        `${JSON.stringify({ version, assets, audio })};`,
      );
      writeFileSync(swPath, sw);
    },
  };
}

export default defineConfig({
  root: 'web',
  publicDir: 'public',
  plugins: [swManifest()],
  build: { outDir: '../dist', emptyOutDir: true },
  server: { port: 5174, proxy: { '/api': 'http://localhost:3000' } },
  test: {
    root: '.',
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});

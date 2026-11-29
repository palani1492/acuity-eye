import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync, statSync } from 'node:fs';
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

/**
 * Copies the MediaPipe wasm the face detector needs (the non-module "internal" pair, about 15 MB) from
 * node_modules into web/public/mediapipe/wasm/ so it is served from this site (no CDN). Git-ignored.
 */
function mediapipeWasm(): Plugin {
  return {
    name: 'nazar-mediapipe-wasm',
    buildStart() {
      const from = join(import.meta.dirname, 'node_modules/@mediapipe/tasks-vision/wasm');
      const to = join(import.meta.dirname, 'web/public/mediapipe/wasm');
      if (!existsSync(from)) return;
      mkdirSync(to, { recursive: true });
      for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
        const dst = join(to, f);
        if (!existsSync(dst) || statSync(dst).size !== statSync(join(from, f)).size) copyFileSync(join(from, f), dst);
      }
    },
  };
}

export default defineConfig({
  root: 'web',
  publicDir: 'public',
  plugins: [mediapipeWasm(), swManifest()],
  build: { outDir: '../dist', emptyOutDir: true },
  server: { port: 5174, proxy: { '/api': 'http://localhost:3000' } },
  test: {
    root: '.',
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});

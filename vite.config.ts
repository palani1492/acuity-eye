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
    name: 'acuity-sw-manifest',
    apply: 'build',
    closeBundle() {
      const dist = join(import.meta.dirname, 'dist');
      const swPath = join(dist, 'sw.js');
      if (!existsSync(swPath)) return;
      const assets = readdirSync(join(dist, 'assets')).sort().filter((f) => !f.startsWith('vad-engine')).map((f) => `/assets/${f}`);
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
    name: 'acuity-mediapipe-wasm',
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

/**
 * Self-hosts the on-device OCR (glasses prescription preview): copies the tesseract.js worker, its LSTM-only core
 * and the fast English model into web/public/ocr/ (git-ignored), so no CDN is called at runtime.
 */
function ocrAssets(): Plugin {
  return {
    name: 'acuity-ocr-assets',
    buildStart() {
      const root = import.meta.dirname;
      const out = join(root, 'web', 'public', 'ocr');
      mkdirSync(join(out, 'lang'), { recursive: true });
      const copy = (from: string, to: string) => existsSync(from) && copyFileSync(from, join(out, to));
      copy(join(root, 'node_modules', 'tesseract.js', 'dist', 'worker.min.js'), 'worker.min.js');
      const core = join(root, 'node_modules', 'tesseract.js-core');
      if (existsSync(core)) for (const f of readdirSync(core)) if (/-lstm\.wasm\.js$/.test(f)) copy(join(core, f), f);
      copy(join(root, 'web', 'vendor', 'eng.traineddata.gz'), join('lang', 'eng.traineddata.gz'));
    },
  };
}

/**
 * Self-hosts the optional Silero speech detector (off by default, ?vad=silero): the model, the audio worklet and the
 * onnxruntime wasm go to web/public/vad/ (git-ignored), so nothing is fetched from a CDN. Nothing here loads unless the flag is on.
 */
function vadAssets(): Plugin {
  return {
    name: 'acuity-vad-assets',
    buildStart() {
      const root = import.meta.dirname;
      const out = join(root, 'web', 'public', 'vad');
      mkdirSync(out, { recursive: true });
      const copy = (from: string, to: string) => {
        if (!existsSync(from)) return;
        const dst = join(out, to);
        if (!existsSync(dst) || statSync(dst).size !== statSync(from).size) copyFileSync(from, dst);
      };
      const vad = join(root, 'node_modules', '@ricky0123', 'vad-web', 'dist');
      copy(join(vad, 'silero_vad_v5.onnx'), 'silero_vad_v5.onnx');
      copy(join(vad, 'vad.worklet.bundle.min.js'), 'vad.worklet.bundle.min.js');
      const ort = join(root, 'node_modules', 'onnxruntime-web', 'dist');
      for (const f of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) copy(join(ort, f), f);
    },
  };
}

export default defineConfig({
  root: 'web',
  publicDir: 'public',
  plugins: [mediapipeWasm(), ocrAssets(), vadAssets(), swManifest()],
  build: { outDir: '../dist', emptyOutDir: true },
  server: { port: 5174, proxy: { '/api': 'http://localhost:3000' } },
  test: {
    root: '.',
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});

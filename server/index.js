import express from 'express';
import compression from 'compression';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createGuard } from './guard.js';
import { sarvamTranscribe } from './sarvam.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const LANGS = new Set(['unknown', 'ta-IN', 'hi-IN', 'en-IN', 'bn-IN', 'mr-IN', 'te-IN', 'gu-IN', 'kn-IN', 'od-IN', 'or-IN', 'ml-IN', 'pa-IN']);
// Sarvam uses od-IN for Odia; browsers use or-IN.
const SARVAM_LANG = { 'or-IN': 'od-IN' };

/** @param {string} origin @param {string | undefined} host comma separated host names @param {Set<string>} extra */
export function originAllowed(origin, host, extra) {
  // `host` may be one value or several (Host and X-Forwarded-Host): behind a proxy the public name is in the second.
  if (extra.has(origin.replace(/\/+$/, ''))) return true;
  let u;
  try {
    u = new URL(origin);
  } catch {
    return false;
  }
  if (u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]') return true;
  return String(host ?? '')
    .split(',')
    .some((h) => h.trim() !== '' && h.trim() === u.host);
}

/**
 * Build the Express app. `env` is injected so tests can run with or without a key.
 * The server never receives or stores test results: those stay on the phone and travel only in a link's #fragment.
 * Its only job beyond static files is optional speech-to-text for one short answer word.
 * @param {Record<string, string | undefined>} env
 * @param {{ transcribe?: typeof sarvamTranscribe, guard?: ReturnType<typeof createGuard> }} [deps]
 */
export function createApp(env, deps = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    // Same headers vercel.json sets, for the Docker / Node server. No CSP on purpose.
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'microphone=(self), geolocation=()');
    next();
  });
  app.use(compression());
  app.set('trust proxy', 1);
  const key = env.SARVAM_API_KEY || '';
  const hasStt = Boolean(key);
  const transcribe = deps.transcribe ?? sarvamTranscribe;
  // One answer word is about 1.5 s at ₹0.49/min ≈ ₹0.01; 3000 clips ≈ ₹30/day. Counts are per server instance.
  // Per-IP hour limit and the all-users daily cap are env vars. A hall or school behind one NAT shares one IP: raise RATE_PER_HOUR there.
  const guard =
    deps.guard ??
    createGuard({
      perHour: Number(env.RATE_PER_HOUR) || 300,
      dailyCap: Number(env.RATE_PER_DAY) || Number(env.DAILY_STT_CAP) || 3000,
    });
  const allowedOrigins = new Set(
    String(env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean),
  );

  // Browsers always send Origin on a POST. Allow the app's own origin (same host), localhost, and ALLOWED_ORIGINS; refuse other sites
  // calling the paid speech API from a page. Calls with no Origin (curl, server to server, same-origin GET) pass; the rate limit covers them.
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (!origin || originAllowed(String(origin), `${req.headers.host ?? ''},${req.headers['x-forwarded-host'] ?? ''}`, allowedOrigins)) return next();
    res.status(403).json({ error: 'origin not allowed' });
  });

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.get('/api/config', (_req, res) => res.json({ stt: hasStt }));

  app.post('/api/stt', express.raw({ type: ['audio/*', 'video/webm', 'application/octet-stream'], limit: '1mb' }), async (req, res) => {
    if (!hasStt) return res.status(501).json({ error: 'key not set' });
    const lang = String(req.query.lang || '');
    if (!LANGS.has(lang)) return res.status(400).json({ error: 'bad lang' });
    if (!Buffer.isBuffer(req.body) || req.body.length < 200) return res.status(400).json({ error: 'no audio' });
    const verdict = guard.check(req.ip || 'unknown');
    if (verdict !== 'ok') return res.status(429).json({ error: 'limit', reason: verdict, fallback: 'browser' });
    try {
      const mime = String(req.headers['content-type'] || 'audio/webm').split(';')[0];
      const out = await transcribe({ key, audio: req.body, mime, lang: SARVAM_LANG[lang] ?? lang });
      const r = typeof out === 'string' ? { text: out, lang: null } : out;
      res.json({ text: r.text, lang: r.lang === 'od-IN' ? 'or-IN' : r.lang });
    } catch (e) {
      console.error('stt failed:', e instanceof Error ? e.message : e);
      res.status(502).json({ error: 'stt failed', fallback: 'browser' });
    }
  });

  app.get('/api/usage', (req, res) => {
    if (!env.USAGE_TOKEN || req.query.token !== env.USAGE_TOKEN) return res.status(404).json({ error: 'not found' });
    res.json({ stt: guard.counts() });
  });

  const dist = path.join(root, 'dist');
  const staticDir = existsSync(path.join(dist, 'index.html')) ? dist : path.join(root, 'web');
  app.use(
    express.static(staticDir, {
      maxAge: '1h',
      index: 'index.html',
      setHeaders: (res, file) => {
        if (file.endsWith('sw.js')) res.setHeader('Cache-Control', 'no-cache');
        else if (file.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        else if (file.endsWith('.webmanifest')) res.setHeader('Content-Type', 'application/manifest+json');
      },
    }),
  );
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(staticDir, 'index.html')));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'not found' }));
  return app;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  createApp(process.env).listen(port, () => {
    console.log(`Acuity on http://localhost:${port}`);
  });
}

/*
 * Acuity service worker: after one online visit the app opens and works with no network.
 *
 * Installed with the app: the shell plus every built file in /assets (about 0.8 MB: the app, its CSS and all
 * language bundles), so the eye test works offline in any language.
 * Recorded clips (/audio/<lang>/*.mp3, about 1.2 MB per language, 7.1 MB for all six) are cached for the
 * user's language only: the page sends { type: 'precache-audio', lang } on load and when the language changes.
 * Any other clip is cached the first time it plays.
 *
 * `BUILD` is filled in by the build (vite.config.ts, plugin "acuity-sw-manifest") from the files in dist/.
 * It is empty when running from source, so the worker then caches only the shell and what the page fetches.
 */
const BUILD = /*BUILD_MANIFEST*/ { version: 'dev', assets: [], audio: {} };
const CACHE = `acuity-${BUILD.version}`;
const PRECACHE = [
  '/',
  '/manifest.webmanifest',
  '/icons/favicon.svg',
  '/icons/icon-192.png',
  '/fonts/instrument-sans.woff2',
  ...BUILD.assets,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('message', (event) => {
  const msg = event.data;
  if (!msg || msg.type !== 'precache-audio') return;
  const files = BUILD.audio[msg.lang];
  if (!files) return;
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      for (const f of files) {
        if (!(await cache.match(f))) await cache.add(f).catch(() => {});
      }
    }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => (k.startsWith('acuity-') || k.startsWith('nazar-')) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.status === 200 && res.type === 'basic') cache.put(request, res.clone()).catch(() => {});
  return res;
}

async function networkFirstPage(request) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    if (res.status === 200 && res.type === 'basic') cache.put('/', res.clone()).catch(() => {});
    return res;
  } catch (err) {
    const fallback = await cache.match('/');
    if (fallback) return fallback;
    throw err;
  }
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    if (res.status === 200 && res.type === 'basic') cache.put(request, res.clone()).catch(() => {});
    return res;
  } catch (err) {
    const hit = await cache.match(request);
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (request.headers.has('range')) return;

  // The launch page (/launch/) is a separate static page. It must never be stored as the app shell ('/'), so it
  // gets its own network-first handling under its own URL; it works offline only after one visit.
  if (url.pathname.startsWith('/launch/')) {
    event.respondWith(networkFirst(request));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstPage(request));
    return;
  }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/audio/') || url.pathname.startsWith('/mediapipe/') || PRECACHE.includes(url.pathname)) {
    event.respondWith(cacheFirst(request));
  }
});

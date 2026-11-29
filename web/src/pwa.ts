/** Register the offline service worker. Production builds only; errors are ignored. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const register = () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* offline support is optional */
    });
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

/** Keep the screen on. Returns a release function; a no-op when unsupported. */
export async function requestWakeLock(): Promise<() => void> {
  if (!('wakeLock' in navigator)) return () => {};
  let sentinel: WakeLockSentinel | null = null;
  let released = false;

  const acquire = async () => {
    if (released || sentinel) return;
    try {
      const s = await navigator.wakeLock.request('screen');
      if (released) {
        void s.release().catch(() => {});
        return;
      }
      sentinel = s;
      s.addEventListener('release', () => {
        if (sentinel === s) sentinel = null;
      });
    } catch {
      /* denied or page hidden */
    }
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') void acquire();
  };

  document.addEventListener('visibilitychange', onVisible);
  // Never let a stalled wake-lock request (seen in home-screen apps) hold up the test.
  await Promise.race([acquire(), new Promise<void>((r) => setTimeout(r, 1500))]);

  return () => {
    released = true;
    document.removeEventListener('visibilitychange', onVisible);
    const s = sentinel;
    sentinel = null;
    if (s) void s.release().catch(() => {});
  };
}

/** Ask the service worker to keep this language's recorded clips for offline use. Safe to call often. */
export function precacheAudio(lang: string): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.ready
    .then((reg) => reg.active?.postMessage({ type: 'precache-audio', lang }))
    .catch(() => {});
}

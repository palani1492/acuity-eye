import type { Page } from '@playwright/test';

/**
 * No sound in test runs. Speech "finishes" at once and clips act as autoplay-blocked, so the app takes its
 * normal fallbacks instead of hanging. Web Audio and every media element are silenced for all specs in e2e/test.ts
 * (WebKit has no --mute-audio).
 */
export async function silence(page: Page, o: { countdown?: boolean; tapGuard?: boolean } = {}) {
  // The first eye's walk-back countdown is off in tests (a tap goes straight on); hands-free.spec.ts turns it on.
  if (!o.countdown) await page.addInitScript(() => ((window as unknown as { __acuityNoCountdown: boolean }).__acuityNoCountdown = true));
  // Tests click faster than any person, so the double-tap guard is off unless a test asks for it (edge.spec.ts).
  if (!o.tapGuard) await page.addInitScript(() => ((window as unknown as { __acuityNoTapGuard: boolean }).__acuityNoTapGuard = true));
  await page.addInitScript(() => {
    if (window.speechSynthesis) {
      window.speechSynthesis.speak = (u: SpeechSynthesisUtterance) => {
        setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 10);
      };
    }
    HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('muted in tests', 'NotAllowedError'));
  });
}

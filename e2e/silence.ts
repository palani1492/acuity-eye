import type { Page } from '@playwright/test';

/**
 * No sound in test runs. Speech "finishes" at once and clips act as autoplay-blocked, so the app takes its
 * normal fallbacks instead of hanging. The Web Audio metronome is muted by --mute-audio in playwright.config.ts.
 */
export async function silence(page: Page) {
  await page.addInitScript(() => {
    if (window.speechSynthesis) {
      window.speechSynthesis.speak = (u: SpeechSynthesisUtterance) => {
        setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 10);
      };
    }
    HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('muted in tests', 'NotAllowedError'));
  });
}

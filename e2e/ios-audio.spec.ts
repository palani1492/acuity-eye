import { test, expect, type Page } from './test';
import { fakeRecognition } from './fake-rec';

/**
 * iPhone Safari can start a clip and then never fire "ended" (for example while the mic is open). The app must not wait
 * on it: the pad works during the intro, and the intro itself gives up after the watchdog.
 * Here clips "play" silently and never end; speech synthesis is off, so nothing makes a sound.
 */
// Tests click faster than a person: keep the app's double-tap guard off (see e2e/silence.ts).
test.beforeEach(({ page }) => page.addInitScript(() => ((window as unknown as Record<string, unknown>).__acuityNoTapGuard = true)));

async function stuckClips(page: Page) {
  await fakeRecognition(page);
  await page.route('**/api/config', (r) => r.fulfill({ json: { stt: false } }));
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance = undefined;
    (window as unknown as Record<string, unknown>).__acuityNoCountdown = true;
    HTMLMediaElement.prototype.play = function () {
      this.muted = true;
      return Promise.resolve(); // started, and never ends
    };
    if (!localStorage.getItem('eyecheck.settings')) localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'en' }));
  });
}

async function toFirstE(page: Page) {
  await page.goto('/');
  await page.getByTestId('start').click();
  await page.getByTestId('who-next').click();
  await page.getByTestId('card-done').click();
  await page.getByTestId('dist-ready').click();
  await page.getByTestId('eye-start').click();
  await expect(page.getByTestId('optotype')).toBeVisible();
}

test('a clip that never ends does not lock the pad: a tap during the intro is taken at once', async ({ page }) => {
  await stuckClips(page);
  await toFirstE(page);
  const e = page.getByTestId('optotype');
  const dir = (await e.getAttribute('data-dir'))!;
  await page.locator(`.pad [data-answer="${dir}"]`).click();
  // The next E (or the next line) appears without waiting for the clip.
  await expect(e).toHaveAttribute('data-trial', '1', { timeout: 3000 });
});

test('a clip that never ends: the intro gives up and listening starts', async ({ page }) => {
  await stuckClips(page);
  await toFirstE(page);
  await expect(page.getByTestId('voice-status')).toContainText(/Listening|Say/, { timeout: 25_000 });
});

test('on a phone the card stands upright and fits the screen', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phones only');
  await stuckClips(page);
  await page.goto('/');
  await page.getByTestId('start').click();
  await page.getByTestId('who-next').click();
  const box = page.getByTestId('card-box');
  await expect(box).toHaveAttribute('data-upright', 'yes');
  // Drag to the largest size: still fully on screen, and still card-shaped (85.6 / 54).
  await page.getByTestId('card-slider').fill(await page.getByTestId('card-slider').getAttribute('max') as string);
  const b = (await box.boundingBox())!;
  const vw = page.viewportSize()!.width;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(vw);
  expect(b.height / b.width).toBeCloseTo(85.6 / 54, 1);
});

test('an impossible saved card size (screen under 50 mm across) asks for the card again', async ({ page }) => {
  await stuckClips(page);
  // Set after load: Linux WebKit can report another pixel ratio inside an init script (the app then asks for the card).
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('eyecheck.calibration', JSON.stringify({ pxPerMm: 40, dpr: window.devicePixelRatio, at: '' })));
  await page.goto('/');
  await page.getByTestId('start').click();
  await page.getByTestId('who-next').click();
  await expect(page.getByTestId('card-box')).toBeVisible();
});

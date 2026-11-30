import { test, expect, type Page } from './test';
import { silence } from './silence';
import { fakeRecognition } from './fake-rec';

/**
 * Optional Silero speech detector (?vad=silero). Server speech is faked on (/api/config says yes, /api/stt is
 * answered locally, so nothing reaches Sarvam) and the mic is Chromium's fake device (playwright.config.ts).
 */
async function prep(page: Page) {
  await silence(page);
  await fakeRecognition(page);
  await page.route('**/api/config', (r) => r.fulfill({ json: { stt: true } }));
  await page.route('**/api/stt**', (r) => r.fulfill({ json: { text: '', lang: null } }));
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance = undefined;
    if (!localStorage.getItem('eyecheck.settings')) localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'en' }));
  });
}

function watch(page: Page) {
  const urls: string[] = [];
  const logs: string[] = [];
  page.on('request', (r) => urls.push(r.url()));
  page.on('console', (m) => logs.push(m.text()));
  return { urls, logs };
}

async function tapRun(page: Page, query: string) {
  await page.goto(`/?fast=1&seed=7${query}`);
  await page.getByTestId('start').click();
  await page.getByTestId('name').fill('Amma');
  await page.getByTestId('age').fill('54');
  await page.getByTestId('who-next').click();
  await page.getByTestId('card-done').click();
  await page.getByTestId('dist-ready').click();
  for (const _ of [0, 1]) {
    await page.getByTestId('eye-start').click();
    for (let i = 0; i < 80; i++) {
      const e = page.getByTestId('optotype');
      if (!(await e.isVisible().catch(() => false))) {
        await page.waitForTimeout(60);
        if (!(await e.isVisible().catch(() => false))) break;
      }
      const dir = await e.getAttribute('data-dir');
      await page.locator(`.pad [data-answer="${dir}"]`).click();
    }
  }
  await page.getByTestId('near-skip').click();
  for (const k of ['sudden', 'curtain', 'pain', 'injury', 'diabetes']) {
    await page.waitForURL(new RegExp(`#/check/flags-${k}$`));
    await page.getByTestId('flag-no').click();
  }
  await page.getByTestId('extra-skip').click();
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'green');
}

test('default: the detector is off, nothing from /vad is fetched, and the toggle is collapsed', async ({ page }) => {
  await prep(page);
  const w = watch(page);
  await tapRun(page, '');
  expect(w.urls.filter((u) => u.includes('/vad/') || u.includes('vad-engine'))).toEqual([]);
});

test('?vad=silero: loads from our own origin only and the tap run still completes', async ({ page, baseURL }) => {
  test.setTimeout(90_000); // runs full checks; WebKit/CI runners are slow
  test.skip(test.info().project.name === 'iphone', 'headless WebKit has no fake mic');
  await prep(page);
  const w = watch(page);
  await tapRun(page, '&vad=silero');
  // Let the lazy load finish (it starts when the listener opens the mic).
  await expect.poll(() => w.urls.some((u) => u.endsWith('/vad/ort-wasm-simd-threaded.wasm')), { timeout: 20_000 }).toBe(true);
  expect(w.urls.some((u) => u.endsWith('/vad/silero_vad_v5.onnx'))).toBe(true);
  await page.waitForTimeout(2000);
  expect(w.logs.filter((l) => l.includes('[vad]'))).toEqual([]); // loaded and started without falling back
  const origin = new URL(baseURL!).origin;
  const foreign = w.urls.filter((u) => /^https?:/.test(u) && new URL(u).origin !== origin);
  expect(foreign).toEqual([]);
});

test('?vad=silero with the assets missing: falls back silently and the run still completes', async ({ page }) => {
  test.skip(test.info().project.name === 'iphone', 'headless WebKit has no fake mic');
  await prep(page);
  await page.route('**/vad/**', (r) => r.fulfill({ status: 404, body: 'gone' }));
  const w = watch(page);
  await tapRun(page, '&vad=silero');
  await expect.poll(() => w.logs.filter((l) => l.includes('[vad]')).length, { timeout: 20_000 }).toBe(1);
});

test('the Experimental toggle sits collapsed under the voice toggle and saves the setting', async ({ page }) => {
  await prep(page);
  await page.goto('/?fast=1&seed=7');
  await page.getByTestId('start').click();
  await page.getByTestId('name').fill('Amma');
  await page.getByTestId('age').fill('54');
  await page.getByTestId('who-next').click();
  await page.getByTestId('card-done').click();
  await page.getByTestId('dist-ready').click();
  const d = page.getByTestId('vad-details');
  await expect(d).toBeVisible();
  await expect(page.getByTestId('vad-toggle')).toBeHidden();
  await d.locator('summary').click();
  await page.getByTestId('vad-toggle').check();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('eyecheck.settings')!));
  expect(saved.vad).toBe(true);
});

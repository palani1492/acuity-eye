import { test, expect, type Page } from '@playwright/test';
import { silence } from './silence';
import { fakeRecognition } from './fake-rec';

async function prep(page: Page, stt: boolean) {
  await silence(page);
  await fakeRecognition(page);
  await page.route('**/api/config', (r) => r.fulfill({ json: { stt } }));
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance = undefined;
    if (!localStorage.getItem('eyecheck.settings')) localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'en' }));
  });
}

async function toDistance(page: Page) {
  await page.goto('/?fast=1&seed=7');
  await page.getByTestId('start').click();
  await page.getByTestId('name').fill('Amma');
  await page.getByTestId('age').fill('54');
  await page.getByTestId('who-next').click();
  await page.getByTestId('card-done').click();
  await expect(page.getByTestId('dist-title')).toBeVisible();
}

test('distance screen shows the brightness and glare checklist', async ({ page }) => {
  await prep(page, false);
  await toDistance(page);
  await expect(page.getByTestId('prep')).toBeVisible();
  await expect(page.getByTestId('prep-bright')).toHaveText('Screen brightness to full');
  await expect(page.getByTestId('prep-glare')).toHaveText('No window or bright light behind the phone');
  await expect(page.getByTestId('prep-lights')).toHaveText('Room lights on');
  await expect(page.getByTestId('dist-ready')).toBeVisible(); // same screen, same flow
});

test('checklist is translated', async ({ page }) => {
  await prep(page, false);
  await page.addInitScript(() => localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'hi' })));
  await toDistance(page);
  await expect(page.getByTestId('prep-bright')).toHaveText('स्क्रीन की चमक पूरी करें');
});

test('voice badge: browser when the server has no speech key', async ({ page }) => {
  await prep(page, false);
  await page.goto('/?fast=1&seed=7');
  await expect(page.getByTestId('voice-badge')).toHaveText('Voice: browser'); // home
  await toDistance(page);
  await page.getByTestId('dist-ready').click();
  await page.getByTestId('eye-start').click();
  await expect(page.getByTestId('optotype')).toBeVisible();
  await expect(page.getByTestId('voice-badge')).toHaveText('Voice: browser');
  await expect(page.getByTestId('voice-badge')).toHaveAttribute('aria-live', 'polite');
});

test('voice badge: Sarvam when the key is set, then browser after a 502', async ({ page }) => {
  test.skip(test.info().project.name === 'iphone', 'headless WebKit has no fake camera or mic');
  test.setTimeout(60_000);
  await prep(page, true);
  let hits = 0;
  await page.route('**/api/stt**', (r) => {
    hits++;
    return r.fulfill({ status: 502, json: { error: 'down' } });
  });
  await page.goto('/?fast=1&seed=7');
  await expect(page.getByTestId('voice-badge')).toHaveText('Voice: Sarvam'); // home
  await toDistance(page);
  await page.getByTestId('dist-ready').click();
  await page.getByTestId('eye-start').click();
  await expect(page.getByTestId('optotype')).toBeVisible();
  await expect(page.getByTestId('voice-badge')).toHaveText('Voice: Sarvam');
  // The fake mic tone is sent to /api/stt; the mocked 502 makes the listener fall back to the browser recogniser.
  await expect(page.getByTestId('voice-badge')).toHaveText('Voice: browser', { timeout: 40_000 });
  expect(hits).toBeGreaterThan(0);
});

test('voice badge: off when voice is turned off, and on the sample run', async ({ page }) => {
  await prep(page, false);
  await page.addInitScript(() => localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'en', voice: false })));
  await toDistance(page);
  await page.getByTestId('dist-ready').click();
  await page.getByTestId('eye-start').click();
  await expect(page.getByTestId('voice-badge')).toHaveText('Voice: off — tap to answer');
  const page2 = await page.context().newPage();
  await prep(page2, false);
  await page2.goto('/?sample=1&fast=1');
  await expect(page2.getByTestId('voice-badge')).toHaveText('Sample run');
});

test('haptics: a short tick when an answer is accepted (vibrate stubbed)', async ({ page }) => {
  await prep(page, false);
  await page.addInitScript(() => {
    const calls: unknown[] = [];
    (window as unknown as Record<string, unknown>).__vibes = calls;
    Object.defineProperty(navigator, 'vibrate', { value: (p: unknown) => (calls.push(p), true), configurable: true });
  });
  await toDistance(page);
  await page.getByTestId('dist-ready').click();
  await page.getByTestId('eye-start').click();
  const dir = await page.getByTestId('optotype').getAttribute('data-dir');
  await page.locator(`.pad [data-answer="${dir}"]`).click();
  expect(await page.evaluate(() => (window as unknown as { __vibes: unknown[] }).__vibes)).toContain(25);
});

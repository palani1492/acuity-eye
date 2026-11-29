import { test, expect, type Page } from '@playwright/test';
import { silence } from './silence';
import { fakeRecognition } from './fake-rec';

// Nobody should walk back to the phone between eyes: the second eye and the pinhole start by voice or by a countdown.

async function prep(page: Page, o: { countdown?: boolean; voice?: boolean } = {}) {
  await silence(page, { countdown: o.countdown });
  await fakeRecognition(page);
  await page.route('**/api/config', (r) => r.fulfill({ json: { stt: false } }));
  await page.addInitScript((voice) => {
    (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance = undefined;
    localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'en', voice }));
  }, o.voice ?? true);
}

async function setup(page: Page, query = '?fast=1&seed=7') {
  await page.goto(`/${query}`);
  await page.getByTestId('start').click();
  await page.getByTestId('name').fill('Amma');
  await page.getByTestId('age').fill('54');
  await page.getByTestId('who-next').click();
  await page.getByTestId('card-done').click();
  await page.getByTestId('dist-ready').click();
}

async function answerEye(page: Page, seeTo = '6/6') {
  const ORDER = ['6/60', '6/36', '6/24', '6/18', '6/12', '6/9', '6/6'];
  const e = page.getByTestId('optotype');
  await expect(e).toBeVisible();
  for (let i = 0; i < 80; i++) {
    if (!(await e.isVisible().catch(() => false))) {
      await page.waitForTimeout(60);
      if (!(await e.isVisible().catch(() => false))) return;
    }
    const line = (await e.getAttribute('data-line'))!;
    const dir = ORDER.indexOf(line) <= ORDER.indexOf(seeTo) ? await e.getAttribute('data-dir') : 'cantsee';
    await page.locator(`.pad [data-answer="${dir}"]`).click();
  }
  throw new Error('eye test did not end');
}

async function sayAloud(page: Page, text: string) {
  await expect.poll(() => page.evaluate((t) => (window as unknown as { __fakeSay: (t: string) => boolean }).__fakeSay(t), text), { timeout: 4000 }).toBe(true);
}

test('second eye: saying "start" from the mark begins it; no setup toggles on that screen', async ({ page }) => {
  await prep(page);
  await setup(page);
  await expect(page.getByTestId('chart-seg')).toBeVisible();
  await page.getByTestId('eye-start').click();
  await answerEye(page);
  await page.waitForURL(/#\/check\/cover-left$/);
  await expect(page.getByTestId('countdown')).toBeVisible();
  await expect(page.getByTestId('count-note')).toContainText('Say “start”');
  await expect(page.getByTestId('voice-toggle')).toHaveCount(0);
  await expect(page.getByTestId('chart-seg')).toHaveCount(0);
  await sayAloud(page, 'start');
  await expect(page.getByTestId('optotype')).toBeVisible();
  await expect(page).toHaveURL(/left/);
});

test('second eye: "wait" pauses the countdown, a tap on Start still works', async ({ page }) => {
  await prep(page);
  await setup(page);
  await page.getByTestId('eye-start').click();
  await answerEye(page);
  await page.waitForURL(/#\/check\/cover-left$/);
  await sayAloud(page, 'wait');
  await expect(page.getByTestId('countdown')).toHaveAttribute('data-state', 'paused');
  const n = await page.getByTestId('count-num').textContent();
  await page.waitForTimeout(1500);
  await expect(page.getByTestId('count-num')).toHaveText(n!);
  await expect(page.getByTestId('optotype')).toHaveCount(0);
  await page.getByTestId('eye-start').click();
  await expect(page.getByTestId('optotype')).toBeVisible();
});

test('second eye with voice off: the countdown starts it by itself', async ({ page }) => {
  await prep(page, { voice: false });
  await setup(page);
  await page.getByTestId('eye-start').click();
  await answerEye(page);
  await page.waitForURL(/#\/check\/cover-left$/);
  await expect(page.getByTestId('count-note')).toContainText('starts by itself');
  await expect(page.getByTestId('optotype')).toBeVisible({ timeout: 12_000 });
});

test('first eye: after Start, a walk-back countdown runs, and "start" skips it', async ({ page }) => {
  await prep(page, { countdown: true });
  await setup(page, '?seed=7');
  await page.getByTestId('eye-start').click();
  await expect(page.getByTestId('cover-title')).toHaveText('Walk back to your mark, 3 m away.');
  await expect(page.getByTestId('eye-start')).toHaveText('Start now');
  await expect(page.getByTestId('countdown')).toBeVisible();
  await expect(page.getByTestId('optotype')).toHaveCount(0);
  await sayAloud(page, 'ready');
  await expect(page.getByTestId('optotype')).toBeVisible();
});

test('first eye: the walk-back countdown ends on its own', async ({ page }) => {
  await prep(page, { countdown: true, voice: false });
  await setup(page, '?seed=7');
  await page.getByTestId('eye-start').click();
  await expect(page.getByTestId('countdown')).toBeVisible();
  await expect(page.getByTestId('optotype')).toBeVisible({ timeout: 14_000 });
});

test('pinhole: "skip" by voice moves on to the second eye, which also starts hands-free', async ({ page }) => {
  await prep(page);
  await setup(page);
  await page.getByTestId('eye-start').click();
  await answerEye(page, '6/24');
  await page.waitForURL(/#\/check\/pinhole-right-intro$/);
  await expect(page.getByTestId('countdown')).toBeVisible();
  await expect(page.getByTestId('count-note')).toContainText('skip');
  await sayAloud(page, 'skip');
  await page.waitForURL(/#\/check\/cover-left$/);
  await expect(page.getByTestId('countdown')).toBeVisible();
});

test('pinhole: "start" by voice begins the pinhole test', async ({ page }) => {
  await prep(page);
  await setup(page);
  await page.getByTestId('eye-start').click();
  await answerEye(page, '6/24');
  await page.waitForURL(/#\/check\/pinhole-right-intro$/);
  await sayAloud(page, 'start');
  await expect(page.getByTestId('optotype')).toBeVisible();
});

test('second eye: no repeated intro, so the mic is open when the first E shows; the first eye still waits for it', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'test WebKit has no speech voices, so the slow intro cannot be faked');
  await silence(page);
  await fakeRecognition(page);
  await page.route('**/api/config', (r) => r.fulfill({ json: { stt: false } }));
  await page.addInitScript(() => {
    localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'en', voice: true, chart: 'e' }));
    // The "which way do the arms point" intro takes 4 s to say; everything else ends at once.
    window.speechSynthesis.speak = (u: SpeechSynthesisUtterance) => {
      setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), /arms of the E/.test(u.text) ? 4000 : 10);
    };
  });
  await setup(page);
  const starts = () => page.evaluate(() => (window as unknown as { __recStarts: number }).__recStarts);
  await page.getByTestId('eye-start').click();
  await expect(page.getByTestId('optotype')).toBeVisible();
  const before = await starts();
  await page.waitForTimeout(1500);
  expect(await starts(), 'first eye: no listening while the intro plays').toBe(before);
  await answerEye(page);
  await page.waitForURL(/#\/check\/cover-left$/);
  await expect(page.getByTestId('countdown')).toBeVisible();
  await expect.poll(starts).toBeGreaterThan(before); // the countdown's own listener is running
  const atMark = await starts(); // read before "start": the second eye's listener may open within the same tick
  await sayAloud(page, 'start');
  await expect(page.getByTestId('optotype')).toBeVisible();
  await expect.poll(starts, { timeout: 1500 }).toBeGreaterThan(atMark);
});

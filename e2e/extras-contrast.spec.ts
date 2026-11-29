import { test, expect, type Page } from '@playwright/test';
import { silence } from './silence';
import { fakeRecognition } from './fake-rec';

/** Faint letters (contrast) and the near-point finder: both start from the result screen and never change the light. */

async function openTools(page: Page) {
  const d = page.getByTestId('more-tools');
  if ((await d.getAttribute('open')) === null) await d.locator('summary').first().click();
}

async function prep(page: Page) {
  await silence(page);
  await fakeRecognition(page);
  await page.route('**/api/config', (r) => r.fulfill({ json: { stt: false } }));
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance = undefined;
    if (!localStorage.getItem('eyecheck.settings')) localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'en' }));
    const w = window as unknown as { __tracks: MediaStreamTrack[] };
    w.__tracks = [];
    const md = navigator.mediaDevices;
    if (md?.getUserMedia) {
      const orig = md.getUserMedia.bind(md);
      md.getUserMedia = async (c) => {
        const s = await orig(c);
        w.__tracks.push(...s.getTracks());
        return s;
      };
    }
  });
}

/** Answer every E: `see(label)` decides whether this observer reads that step. */
async function answerAll(page: Page, see: (label: string) => boolean, seen?: string[]) {
  for (let i = 0; i < 80; i++) {
    const e = page.getByTestId('optotype');
    if (!(await e.isVisible().catch(() => false))) {
      await page.waitForTimeout(60);
      if (!(await e.isVisible().catch(() => false))) return;
    }
    const dir = await e.getAttribute('data-dir');
    const label = (await e.getAttribute('data-line'))!;
    seen?.push(`${label}|${await e.evaluate((n) => getComputedStyle(n).color)}`);
    await page.locator(`.pad [data-answer="${see(label) ? dir : 'cantsee'}"]`).click();
  }
  throw new Error('test did not end');
}

/** Perfect chart, no red flags: lands on a green result for a person of `age`. */
async function toResult(page: Page, age = '54') {
  await page.goto('/?fast=1&seed=7');
  await page.getByTestId('start').click();
  await page.getByTestId('name').fill('Amma');
  await page.getByTestId('age').fill(age);
  await page.getByTestId('who-next').click();
  await page.getByTestId('card-done').click();
  await page.getByTestId('dist-ready').click();
  for (const _ of [0, 1]) {
    await page.getByTestId('eye-start').click();
    await answerAll(page, () => true);
  }
  await page.getByTestId('near-skip').click();
  for (const k of ['sudden', 'curtain', 'pain', 'injury', 'diabetes']) {
    await page.waitForURL(new RegExp(`#/check/flags-${k}$`));
    await page.getByTestId('flag-no').click();
  }
  await page.getByTestId('extra-skip').click();
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'green');
}

test('faint letters: fading greys at a fixed size, a low score is a hint and the light stays green', async ({ page }) => {
  await prep(page);
  await toResult(page);
  await openTools(page);
  await page.getByTestId('con-open').click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Faint letters');
  await page.getByTestId('con-start').click();
  await page.waitForURL(/#\/check\/contrast$/);
  const seen: string[] = [];
  const first = page.getByTestId('optotype');
  const size0 = await first.evaluate((n) => n.getBoundingClientRect().height);
  await answerAll(page, (l) => Number(l) <= 1.35, seen);
  // Started at 0.00 in pure black; the greys got lighter; 2 E's per passed step, 2 misses end it.
  expect(seen[0]).toBe('0.00|rgb(0, 0, 0)');
  const greys = seen.map((s) => Number(/rgb\((\d+)/.exec(s)![1]));
  for (let i = 1; i < greys.length; i++) expect(greys[i]).toBeGreaterThanOrEqual(greys[i - 1]);
  expect(greys.at(-1)).toBeGreaterThan(200);
  expect(seen.at(-1)!.startsWith('1.50|')).toBe(true);
  expect(seen).toHaveLength(10 * 2 + 2);
  expect(size0).toBeGreaterThan(20);
  // Back on the result: a note, and the light is untouched.
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'green');
  const note = page.getByTestId('notes').locator('[data-note=contrast]');
  await expect(note).toContainText('Faint letters were hard');
  await expect(note).toContainText('early sign of cataract');
});

test('faint letters: read to the faintest step is a calm "seen well" note', async ({ page }) => {
  await prep(page);
  await toResult(page, '30');
  await openTools(page);
  await page.getByTestId('con-open').click();
  await page.getByTestId('con-start').click();
  await answerAll(page, () => true);
  await expect(page.getByTestId('notes').locator('[data-note=contrast]')).toContainText('seen well');
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'green');
});

test('faint letters: not even the first step gives no result, never a cataract hint', async ({ page }) => {
  await prep(page);
  await toResult(page);
  await openTools(page);
  await page.getByTestId('con-open').click();
  await page.getByTestId('con-start').click();
  await answerAll(page, () => false);
  const note = page.getByTestId('notes').locator('[data-note=contrast]');
  await expect(note).toContainText('could not be finished');
  await expect(note).not.toContainText('cataract');
});

const setFace = (page: Page, ipdPx: number | null) => page.evaluate((v) => (window.__acuityFakeFace = v === null ? {} : { ipdPx: v }), ipdPx);
/** Eye gap in video pixels that reads as `cm` centimetres with the default 65 degree field of view. */
const ipdAtCm = (page: Page, cm: number) =>
  page.evaluate((c) => {
    const v = document.querySelector('video')!;
    const long = Math.max(v.videoWidth, v.videoHeight);
    const focal = long / 2 / Math.tan((65 * Math.PI) / 360);
    return (63 * focal) / (c * 10);
  }, cm);

test('near point: camera estimate at "Blurry now" becomes accommodation and a reading add to try; the camera is released', async ({ page }) => {
  test.skip(test.info().project.name === 'iphone', 'headless WebKit has no fake camera or mic');
  await prep(page);
  await page.context().grantPermissions(['camera']);
  await toResult(page);
  await openTools(page);
  await page.getByTestId('np-open').click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Near point finder (preview)');
  await page.evaluate(() => (window.__acuityFakeFace = {}));
  await page.getByTestId('np-start').click();
  await page.waitForURL(/#\/check\/np-measure$/);
  await page.waitForFunction(() => document.querySelector('video')!.videoWidth > 0);
  await expect(page.getByTestId('np-status')).toHaveText('Face the phone');
  await setFace(page, await ipdAtCm(page, 40));
  await expect(page.getByTestId('np-status')).toHaveText('Camera sees your face.');
  await page.getByTestId('np-blurry').click();
  await expect(page.getByTestId('res-np')).toContainText('about 40 cm (camera estimate)');
  await expect(page.getByTestId('np-advice')).toContainText('+1.25');
  await expect(page.getByTestId('np-advice')).toContainText('then confirm at an eye test');
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'green');
  expect(await page.evaluate(() => (window as unknown as { __tracks: MediaStreamTrack[] }).__tracks.filter((t) => t.kind === 'video').map((t) => t.readyState))).toEqual(['ended']); // the camera; the session mic stays open by design
});

test('near point: no face found falls back to a ruler; under 40 gets the distance but no glasses advice', async ({ page }) => {
  await prep(page);
  await page.context().grantPermissions(['camera']);
  await toResult(page, '30');
  await openTools(page);
  await page.getByTestId('np-open').click();
  await page.evaluate(() => (window.__acuityFakeFace = {}));
  await page.getByTestId('np-start').click();
  await page.waitForFunction(() => document.querySelector('video')!.videoWidth > 0);
  await page.getByTestId('np-blurry').click();
  await page.waitForURL(/#\/check\/np-ruler$/);
  await expect(page.getByTestId('np-why')).toContainText('could not find your face');
  await expect(page.getByTestId('np-cm-50')).toHaveText('50 cm or more');
  await page.getByTestId('np-cm-20').click();
  await expect(page.getByTestId('res-np')).toContainText('about 20 cm (measured with a ruler)');
  await expect(page.getByTestId('np-advice')).toHaveCount(0);
});

test('near point: camera denied, or "ruler instead", gives the ruler; 50 cm+ at 54 suggests +1.50', async ({ page }) => {
  await prep(page);
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError'));
  });
  await toResult(page);
  await openTools(page);
  await page.getByTestId('np-open').click();
  await page.getByTestId('np-start').click();
  await expect(page.getByTestId('np-status')).toContainText('camera is not available');
  await page.getByTestId('np-blurry').click();
  await expect(page.getByTestId('np-why')).toContainText('camera is not available');
  await page.getByTestId('np-cm-50').click();
  await expect(page.getByTestId('np-advice')).toContainText('+1.50');
  // Straight to the ruler without the camera, then "needs no glasses" at 25 cm.
  await openTools(page);
  await page.getByTestId('np-open').click();
  await page.getByTestId('np-ruler').click();
  await expect(page.getByTestId('np-why')).toHaveCount(0);
  await page.getByTestId('np-cm-25').click();
  await expect(page.getByTestId('np-advice')).toContainText('focus up close well enough');
});

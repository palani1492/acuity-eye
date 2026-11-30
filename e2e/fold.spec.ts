import { test, expect, type Page } from '@playwright/test';
import { silence } from './silence';

// Hands-free screens are read from 3 m: the countdown and Start must be on screen without scrolling, on dad's 13" laptop
// (1067x540), a phone on its side (932x430) and a 14" MacBook.
const ORDER = ['6/60', '6/36', '6/24', '6/18', '6/12', '6/9', '6/6'];
async function eye(page: Page, seeTo: string) {
  const e = page.locator('[data-testid="optotype"]:visible');
  await expect(e).toBeVisible({ timeout: 15_000 });
  for (let i = 0; i < 120; i++) {
    let seen = false;
    for (let w = 0; w < 20 && !seen; w++) { seen = (await e.count()) > 0; if (!seen) await page.waitForTimeout(100); }
    if (!seen) return;
    const line = (await e.getAttribute('data-line'))!;
    const dir = ORDER.indexOf(line) <= ORDER.indexOf(seeTo) ? await e.getAttribute('data-dir') : 'cantsee';
    await page.locator(`.pad [data-answer="${dir}"]`).click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(120);
  }
}
async function inView(page: Page, id: string, vp: { width: number; height: number }) {
  const b = (await page.getByTestId(id).boundingBox())!;
  expect(b.y, id + ' top').toBeGreaterThanOrEqual(0);
  expect(b.y + b.height, id).toBeLessThanOrEqual(vp.height);
  expect(b.x + b.width, id).toBeLessThanOrEqual(vp.width);
}
for (const [tag, vp] of [['dad', { width: 1067, height: 540 }], ['side', { width: 932, height: 430 }], ['mac', { width: 1512, height: 982 }]] as const)
  test(`countdown and Start stay on screen at ${tag} ${vp.width}x${vp.height}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'laptop', 'sets its own viewport');
    test.setTimeout(180_000);
    await silence(page, { countdown: true });
    await page.setViewportSize(vp);
    await page.route('**/api/config', (r) => r.fulfill({ json: { stt: false } }));
    await page.addInitScript(() => localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'en', voice: false })));
    await page.goto('/?seed=7');
    await page.getByTestId('start').click();
    await page.getByTestId('who-next').click();
    await page.getByTestId('card-done').click();
    await page.getByTestId('dist-ready').click();
    await page.getByTestId('eye-start').click();
    await expect(page.getByTestId('countdown')).toBeVisible();
    await inView(page, 'countdown', vp); await inView(page, 'eye-start', vp);
    await eye(page, '6/24');
    await page.waitForURL(/pinhole-right-intro/, { timeout: 10_000 });
    await page.waitForTimeout(300);
    await inView(page, 'countdown', vp); await inView(page, 'pin-start', vp);
    await page.getByTestId('pin-skip').click();
    await page.waitForURL(/cover-left/);
    await page.waitForTimeout(300);
    await inView(page, 'countdown', vp); await inView(page, 'eye-start', vp);
  });

// The red-green check is read from the mark, so its walk-back screen is a hands-free screen too.
for (const [tag, vp] of [['dad', { width: 1067, height: 540 }], ['side', { width: 932, height: 430 }]] as const)
  test(`red-green walk-back fits on screen at ${tag} ${vp.width}x${vp.height}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'laptop', 'sets its own viewport');
    test.setTimeout(180_000);
    await silence(page);
    await page.setViewportSize(vp);
    await page.route('**/api/config', (r) => r.fulfill({ json: { stt: false } }));
    await page.addInitScript(() => localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'en', voice: false })));
    await page.goto('/?seed=7&fast=1');
    await page.getByTestId('start').click();
    await page.getByTestId('who-next').click();
    await page.getByTestId('card-done').click();
    await page.getByTestId('dist-ready').click();
    for (const _ of [0, 1]) {
      await page.getByTestId('eye-start').click();
      await eye(page, '6/6');
    }
    await page.getByTestId('near-skip').click();
    for (const k of ['sudden', 'curtain', 'pain', 'injury', 'diabetes']) {
      await page.waitForURL(new RegExp(`flags-${k}$`));
      await page.getByTestId('flag-no').click();
    }
    await page.getByTestId('extra-start').click();
    for (let i = 1; i <= 6; i++) {
      await page.waitForURL(new RegExp(`colour-${i}$`));
      await page.getByTestId('digit-none').click();
    }
    for (const s of ['amsler-right', 'amsler-left', 'dial-right', 'dial-left']) {
      await page.waitForURL(new RegExp(`${s}$`));
      await page.getByTestId(`${s.split('-')[0]}-no`).click();
    }
    await page.waitForURL(/duo-mark$/);
    await page.waitForTimeout(300);
    await inView(page, 'countdown', vp); await inView(page, 'mark-start', vp);
  });

// Small phones: no screen may scroll sideways (Undo beside the pad used to stick out 9-24 px at 360-390 px), and the
// home Start button is on the first screen at 360x640.
async function noSideScroll(page: Page, where: string) {
  await page.waitForTimeout(300);
  const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(sw, `${where}: page width`).toBeLessThanOrEqual(cw);
}
for (const vp of [{ width: 360, height: 640 }, { width: 390, height: 844 }])
  test(`no sideways scroll at ${vp.width}x${vp.height}; Start on the first screen`, async ({ page }, info) => {
    test.skip(info.project.name !== 'laptop', 'sets its own viewport');
    await silence(page);
    await page.setViewportSize(vp);
    await page.route('**/api/config', (r) => r.fulfill({ json: { stt: false } }));
    await page.addInitScript(() => localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'en', voice: false })));
    await page.goto('/?seed=7');
    await noSideScroll(page, 'home');
    await inView(page, 'start', vp);
    await page.getByTestId('start').click();
    await page.getByTestId('who-next').click();
    await noSideScroll(page, 'card');
    await page.getByTestId('card-done').click();
    await noSideScroll(page, 'distance');
    await page.getByTestId('dist-ready').click();
    await noSideScroll(page, 'cover eye');
    await page.getByTestId('eye-start').click();
    await expect(page.locator('[data-testid="optotype"]:visible')).toBeVisible();
    await noSideScroll(page, 'test screen');
    await inView(page, 'undo', vp);
    await page.goto('/?seed=7');
    await page.getByTestId('screener').click();
    await noSideScroll(page, 'screener setup');
  });

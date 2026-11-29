import { test, expect, type Page } from '@playwright/test';
import { silence } from './silence';
import { fakeRecognition } from './fake-rec';

const FIXTURE = 'e2e/fixtures/rx-printed.png';

async function prep(page: Page) {
  await silence(page);
  await fakeRecognition(page);
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance = undefined;
    if (!localStorage.getItem('eyecheck.settings')) localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'en' }));
  });
}

/** No request may leave the app's own origin while the photo is read. */
function watchOrigin(page: Page, base: string) {
  const foreign: string[] = [];
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:')) foreign.push(u);
  });
  return foreign;
}

test.describe('glasses prescription (preview)', () => {
  test('photo of a printed slip: read on the phone, review, save, shown on the result', async ({ page, baseURL }) => {
    test.setTimeout(120_000);
    await prep(page);
    const foreign = watchOrigin(page, new URL(baseURL!).origin);
    // Save a stored person with a result, so the result screen can be opened directly.
    await page.goto('/');
    await page.evaluate(() => {
      const p = { id: 'rx1', name: 'Amma', age: 54, at: new Date().toISOString(), distanceMm: 3000, right: { line: '6/9', logmar: 0.18, trials: 6 }, left: { line: '6/9', logmar: 0.18, trials: 6 } };
      localStorage.setItem('eyecheck.people', JSON.stringify([p]));
    });
    await page.goto('/#/result/rx1');
    await expect(page.getByTestId('light')).toBeVisible();
    await page.getByTestId('more-tools').locator('> summary').click();
    await page.getByTestId('rx-add').click();
    await expect(page.getByTestId('rx-preview')).toContainText('Preview: check every number against your slip');
    await page.getByTestId('rx-file').setInputFiles(FIXTURE);
    await expect(page.getByTestId('rx-thumb')).toBeVisible();
    const t0 = Date.now();
    await expect(page.getByTestId('rx-status')).toHaveAttribute('data-state', /found|nothing|fail/, { timeout: 60_000 });
    console.log(`OCR time on fixture: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    await expect(page.getByTestId('rx-status')).toHaveAttribute('data-state', 'found');
    await expect(page.getByTestId('rx-right-sph')).toHaveValue('-1.25');
    await expect(page.getByTestId('rx-right-cyl')).toHaveValue('-0.5');
    await expect(page.getByTestId('rx-right-axis')).toHaveValue('180');
    await expect(page.getByTestId('rx-right-add')).toHaveValue('2');
    await expect(page.getByTestId('rx-left-sph')).toHaveValue('-1');
    await expect(page.getByTestId('rx-left-cyl')).toHaveValue('-0.75');
    await expect(page.getByTestId('rx-left-axis')).toHaveValue('175');
    await expect(page.getByTestId('rx-pd')).toHaveValue('62');
    await expect(page.getByTestId('rx-date')).toHaveValue('2025-03-14');
    await page.getByTestId('rx-save').click();
    await expect(page.getByTestId('rx-line')).toContainText('Glasses on file: R -1.25 / -0.50 x 180 add +2.00, L -1.00 / -0.75 x 175 add +2.00');
    await expect(page.getByTestId('rx-line')).toContainText('2025');
    // Over a year old (by its date) and an eye below the pass line: the hint shows. 6/9 passes 6/12, so it must not.
    await expect(page.locator('[data-note="rx-old"]')).toHaveCount(0);

    // Kept on the phone only: stored locally, and not in the share link.
    const stored = await page.evaluate(() => localStorage.getItem('eyecheck.people'));
    expect(stored).toContain('"rx"');
    const href = decodeURIComponent((await page.getByTestId('share-wa').getAttribute('href'))!);
    const code = href.match(/#\/r\/([A-Za-z0-9_-]+)/)![1];
    const shared = Buffer.from(code.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    expect(shared).not.toMatch(/rx|sph|axis|cyl/i);
    expect(foreign, `requests outside our origin: ${foreign.join(', ')}`).toEqual([]);

    // Survives a reload.
    await page.reload();
    await expect(page.getByTestId('rx-line')).toContainText('Glasses on file');
  });

  test('typed by hand, no photo: pickers on the details screen, saved, reopened', async ({ page }) => {
    await prep(page);
    await page.goto('/?fast=1&seed=7');
    await page.getByTestId('start').click();
    await page.getByTestId('name').fill('Appa');
    await page.getByTestId('age').fill('61');
    await page.getByTestId('rx-add').click();
    await page.getByTestId('rx-right-sph').selectOption('-2.5');
    await page.getByTestId('rx-right-cyl').selectOption('-0.75');
    await page.getByTestId('rx-right-axis').selectOption('90');
    await page.getByTestId('rx-left-sph').selectOption('-2.25');
    await page.getByTestId('rx-date').fill('2024-01-10');
    await page.getByTestId('rx-save').click();
    await expect(page.getByTestId('rx-line')).toContainText('R -2.50 / -0.75 x 90, L -2.25');
    // Reopen: the saved values come back.
    await page.getByTestId('rx-edit').click();
    await expect(page.getByTestId('rx-right-sph')).toHaveValue('-2.5');
    await page.getByTestId('rx-save').click();
    await page.getByTestId('who-next').click();
    await expect(page.getByTestId('card-box')).toBeVisible();
  });

  test('result screen: manual entry saves to the person; old date with a failing eye shows the hint', async ({ page }) => {
    await prep(page);
    await page.goto('/');
    await page.evaluate(() => {
      const p = { id: 'rx2', name: 'Appa', age: 61, at: new Date().toISOString(), distanceMm: 3000, right: { line: '6/24', logmar: 0.6, trials: 6 }, left: { line: '6/9', logmar: 0.18, trials: 6 } };
      localStorage.setItem('eyecheck.people', JSON.stringify([p]));
    });
    await page.goto('/#/result/rx2');
    await page.getByTestId('more-tools').locator('> summary').click();
    await page.getByTestId('rx-add').click();
    await page.getByTestId('rx-right-sph').selectOption('-3');
    await page.getByTestId('rx-date').fill('2023-05-02');
    await page.getByTestId('rx-save').click();
    await expect(page.getByTestId('rx-line')).toContainText('Glasses on file: R -3.00');
    await expect(page.locator('[data-note="rx-old"]')).toContainText('Your prescription is over a year old; ask for a new one at the eye test.');
    // Edit changes it in place.
    await page.getByTestId('rx-edit').click();
    await page.getByTestId('rx-right-sph').selectOption('-3.25');
    await page.getByTestId('rx-save').click();
    await expect(page.getByTestId('rx-line')).toContainText('R -3.25');
  });
});

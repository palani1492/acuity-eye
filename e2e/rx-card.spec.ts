import { test, expect, type Page } from '@playwright/test';
import { silence } from './silence';
import { fakeRecognition } from './fake-rec';

async function prep(page: Page) {
  await silence(page);
  await fakeRecognition(page);
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance = undefined;
    if (!localStorage.getItem('eyecheck.settings')) localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'en' }));
  });
}

const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

test.describe('estimated glasses card', () => {
  test('sample run: card after the eyes, ranges with sign unknown, add +2.00, disclaimer', async ({ page }) => {
    await prep(page);
    await page.goto('/?sample=1&fast=1');
    await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'amber', { timeout: 20_000 });
    const card = page.getByTestId('rx-card');
    await expect(card).toBeVisible();
    await expect(card).toContainText('Estimated glasses card');
    await expect(page.getByTestId('rxc-right-sph')).toHaveText('0.25 to 0.75');
    await expect(page.getByTestId('rxc-left-sph')).toHaveText('1.25 to 1.75');
    await expect(page.getByTestId('rxc-right-cyl')).toHaveText('—');
    await expect(page.getByTestId('rxc-left-axis')).toHaveText('—');
    await expect(page.getByTestId('rxc-right-add')).toHaveText('+2.00');
    await expect(card).toContainText('cannot tell short sight (−) from long sight (+)');
    await expect(card).toContainText('− or + not known');
    await expect(card.locator('dl.rx-card-who')).toContainText('Age');
    await expect(page.getByTestId('rx-card-disclaimer')).toHaveText('Estimate from a screening, not a prescription. An optometrist confirms the exact power.');
    // Verdict first, then the eyes, then the card.
    const order = await page.evaluate(() => {
      const y = (id: string) => document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect().top;
      return [y('light'), y('res-right'), y('rx-card')];
    });
    expect(order[0]).toBeLessThan(order[1]);
    expect(order[1]).toBeLessThan(order[2]);
    await expect(page.getByTestId('rx-change')).toHaveCount(0);
    expect(await noSideScroll(page)).toBe(true);
  });

  test('saved old slip: change line per eye, old slip flagged; see-a-doctor eye gets no number', async ({ page }) => {
    await prep(page);
    await page.goto('/');
    await page.evaluate(() => {
      const p = {
        id: 'rc1',
        name: 'Appa',
        age: 61,
        at: new Date().toISOString(),
        distanceMm: 3000,
        right: { line: '6/18', logmar: 0.477, trials: 6, pinhole: { line: '6/9', logmar: 0.176, trials: 4 } },
        left: { line: '6/9', logmar: 0.176, trials: 6 },
        duo: { right: 'red', left: 'same' },
        dial: { right: true },
        near: { n: 10, trials: 4 },
        rx: { right: { sph: -0.75, cyl: null, axis: null, add: 2 }, left: { sph: -0.5, cyl: null, axis: null, add: 2 }, pd: null, date: '2023-05-02', at: new Date().toISOString() },
      };
      const q = { id: 'rc2', name: 'Paati', age: 70, at: new Date().toISOString(), distanceMm: 3000, right: { line: '6/36', logmar: 0.778, trials: 6, pinhole: { line: '6/36', logmar: 0.778, trials: 4 } }, left: { line: '6/9', logmar: 0.176, trials: 6 } };
      localStorage.setItem('eyecheck.people', JSON.stringify([p, q]));
    });
    await page.goto('/#/result/rc1');
    await expect(page.getByTestId('rx-card')).toBeVisible();
    await expect(page.getByTestId('rxc-right-sph')).toHaveText('−1.25 to −1.75');
    await expect(page.getByTestId('rxc-right-cyl')).toHaveText('possible');
    await expect(page.getByTestId('rxc-right-add')).toHaveText('+2.50');
    await expect(page.getByTestId('rx-change')).toBeVisible();
    // Until the family says whether the glasses were on, no comparison is drawn: the two cases mean opposite things.
    await expect(page.getByTestId('rxc-change-right')).toHaveCount(0);
    await page.getByTestId('rxc-worn-no').click();
    await expect(page.getByTestId('rxc-worn-no')).toHaveAttribute('aria-pressed', 'true');
    // Old vs today as a table: eye, old, today, one-word change. No arrows, no sentences.
    await expect(page.getByTestId('rxc-change-right')).toHaveText(['Right eye', '−0.75', '−1.25 to −1.75', 'Stronger'].join(''));
    await expect(page.getByTestId('rxc-change-left')).toHaveText(['Left eye', '−0.50', '0.25 to 0.75', 'About the same'].join(''));
    await expect(page.getByTestId('rxc-change-add')).toHaveText(['Reading', '+2.00', '+2.50', 'Stronger'].join(''));
    await expect(page.getByTestId('rxc-slip-old')).toHaveText('Your slip is over a year old.');
    // Glasses on: the result is what is left over on top of them. 6/9 left eye → still clear; 6/18 right → stronger.
    await page.getByTestId('rxc-worn-yes').click();
    await expect(page.getByTestId('rxc-change-right')).toHaveText(['Right eye', '−0.75', 'About 1.25 to 1.75 stronger'].join(''));
    await expect(page.getByTestId('rxc-change-left')).toHaveAttribute('data-change', 'stronger');
    await expect(page.getByTestId('rxc-change-add')).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('rxc-worn-yes')).toHaveAttribute('aria-pressed', 'true');
    // The existing "Glasses on file" line still shows.
    await expect(page.getByTestId('rx-line')).toContainText('Glasses on file');
    expect(await noSideScroll(page)).toBe(true);

    await page.goto('/#/result/rc2');
    await expect(page.getByTestId('rxc-right')).toHaveAttribute('data-sph', 'doctor');
    await expect(page.getByTestId('rxc-right-sph')).toHaveText('Glasses may not fix this: see a doctor');
    await expect(page.getByTestId('rxc-right-add')).toHaveText('—');
    await expect(page.getByTestId('rx-change')).toHaveCount(0);
  });

  test('export: the card saves as a PNG and prints on its own', async ({ page }, info) => {
    test.skip(info.project.name !== 'laptop', 'download and print checks run once, on the laptop project');
    await prep(page);
    await page.goto('/?sample=1&fast=1');
    await expect(page.getByTestId('rx-card')).toBeVisible({ timeout: 20_000 });
    const dl = page.waitForEvent('download');
    await page.getByTestId('rxc-save').click();
    const file = await dl;
    expect(file.suggestedFilename()).toMatch(/^glasses-card-.+\.png$/);
    const buf = await (await import('node:fs/promises')).readFile((await file.path())!);
    expect(buf.subarray(1, 4).toString()).toBe('PNG');
    expect(buf.length).toBeGreaterThan(20_000);
    await expect(page.locator('.rx-card-status')).toHaveText('Card image ready.');
    // Print: only the card is on the page while the dialog is open.
    await page.evaluate(() => {
      (window as unknown as { printed: string[] }).printed = [];
      window.print = () => (window as unknown as { printed: string[] }).printed.push(document.documentElement.className + '|' + !!document.querySelector('#rx-print-root .rx-card'));
    });
    await page.getByTestId('rxc-print').click();
    expect(await page.evaluate(() => (window as unknown as { printed: string[] }).printed)).toEqual([expect.stringMatching(/print-rx.*\|true$/)]);
    await expect(page.locator('#rx-print-root')).toHaveCount(0, { timeout: 3000 });
  });
});

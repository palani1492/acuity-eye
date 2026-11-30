import { test, expect } from '@playwright/test';
import { silence } from './silence';
import { fakeRecognition } from './fake-rec';

test('voice accuracy test: 10 words, scored by the app parser, shareable summary', async ({ page }) => {
  await silence(page);
  await fakeRecognition(page);
  await page.route('**/api/config', (r) => r.fulfill({ json: { stt: false } }));
  await page.goto('/#/speech-test');
  await page.getByTestId('sp-who').fill('Amma');
  await page.getByTestId('sp-lang-en').click();
  await page.getByTestId('sp-start').click();
  const say = (t: string) => expect.poll(() => page.evaluate((x) => (window as unknown as { __fakeSay: (t: string) => boolean }).__fakeSay(x), t), { timeout: 4000 }).toBe(true);
  for (let n = 0; n < 10; n++) {
    await expect(page.getByTestId('sp-count')).toContainText(`${n + 1} / 10`);
    const w = (await page.getByTestId('sp-sub').textContent()) || (await page.getByTestId('sp-word').textContent())!;
    const english = w.replace(/[()↑↓←→?]/g, '').trim().toLowerCase();
    await say(n === 0 ? 'banana' : english);
    await expect(page.getByTestId('sp-status')).toContainText('heard');
  }
  await expect(page.getByTestId('sp-summary')).toContainText('English: 9/10 (90%), 1 speaker, browser');
  await expect(page.getByTestId('sp-summary')).toContainText('heard "banana" → nothing');
});

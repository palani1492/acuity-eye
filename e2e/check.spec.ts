import { test, expect, type Page } from '@playwright/test';
import { silence } from './silence';
import { fakeRecognition } from './fake-rec';

async function prep(page: Page) {
  await silence(page);
  await fakeRecognition(page);
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance = undefined; // silent and quick
    if (!localStorage.getItem('eyecheck.settings')) localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'en' }));
  });
}

/** Answer every E: `see(line)` decides whether this observer sees that line. */
async function answerEye(page: Page, see: (line: string) => boolean) {
  for (let i = 0; i < 80; i++) {
    const e = page.getByTestId('optotype');
    if (!(await e.isVisible().catch(() => false))) {
      await page.waitForTimeout(60);
      if (!(await e.isVisible().catch(() => false))) return;
    }
    const dir = await e.getAttribute('data-dir');
    const line = (await e.getAttribute('data-line'))!;
    await page.locator(`.pad [data-answer="${see(line) ? dir : 'cantsee'}"]`).click();
  }
  throw new Error('eye test did not end');
}

const ORDER = ['6/60', '6/36', '6/24', '6/18', '6/12', '6/9', '6/6'];
const downTo = (finest: string) => (line: string) => ORDER.indexOf(line) <= ORDER.indexOf(finest);

async function setup(page: Page) {
  await page.goto('/?fast=1&seed=7');
  await page.getByTestId('start').click();
  await page.getByTestId('name').fill('Amma');
  await page.getByTestId('age').fill('54');
  await page.getByTestId('who-next').click();
  await expect(page.getByTestId('card-box')).toBeVisible();
  await page.getByTestId('card-done').click();
  await expect(page.getByTestId('dist-title')).toHaveText('Stand 3 metres away');
  await page.getByTestId('dist-ready').click();
}

test('good eyes: both eyes reach 6/6 and the result is green', async ({ page }) => {
  await prep(page);
  await setup(page);
  for (const _ of [0, 1]) {
    await page.getByTestId('eye-start').click();
    await answerEye(page, downTo('6/6'));
  }
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'green');
  await expect(page.getByTestId('res-right')).toContainText('6/6');
  await expect(page.getByTestId('res-left')).toContainText('6/6');
  await expect(page.getByTestId('disclaimer')).toHaveText('Screening only. Not a prescription.');
  // Saved on the phone and listed on home; the size calibration is reused next time.
  await page.getByRole('link', { name: '‹ Home' }).click();
  await expect(page.getByTestId('person')).toContainText('Amma');
  await page.getByTestId('start').click();
  await page.getByTestId('who-next').click();
  await expect(page.getByTestId('dist-title')).toBeVisible();
});

test('weak right eye that improves with the pinhole is amber (glasses likely)', async ({ page }) => {
  await prep(page);
  await setup(page);
  await page.getByTestId('eye-start').click();
  await answerEye(page, downTo('6/24'));
  await page.getByTestId('pin-start').click();
  await answerEye(page, downTo('6/9'));
  await page.getByTestId('eye-start').click();
  await answerEye(page, downTo('6/6'));
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'amber');
  await expect(page.getByTestId('res-right')).toContainText('6/24');
  await expect(page.getByTestId('res-right')).toContainText('with pinhole: 6/9');
});

test('weak eye that does not improve with the pinhole is red (see a doctor)', async ({ page }) => {
  await prep(page);
  await setup(page);
  await page.getByTestId('eye-start').click();
  await answerEye(page, downTo('6/36'));
  await page.getByTestId('pin-start').click();
  await answerEye(page, downTo('6/36'));
  await page.getByTestId('eye-start').click();
  await answerEye(page, () => false);
  await page.getByTestId('pin-skip').click();
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'red');
  await expect(page.getByTestId('res-left')).toContainText('worse than 6/60');
});

test('Tamil: the whole flow speaks the chosen language', async ({ page }) => {
  await prep(page);
  await page.goto('/?fast=1');
  await page.getByTestId('lang').selectOption('ta');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ta');
  await expect(page.getByTestId('start')).toHaveText('பரிசோதனை தொடங்கு');
});

test('the E is drawn at the true physical size for 3 m', async ({ page }) => {
  await prep(page);
  await page.addInitScript(() => localStorage.setItem('eyecheck.calibration', JSON.stringify({ pxPerMm: 10, dpr: window.devicePixelRatio, at: '' })));
  await page.goto('/?fast=1');
  await page.getByTestId('start').click();
  await page.getByTestId('who-next').click();
  await page.getByTestId('dist-ready').click();
  await page.getByTestId('eye-start').click();
  const box = await page.getByTestId('optotype').boundingBox();
  expect(box!.height).toBeCloseTo(436.3, 0); // 6/60 at 3 m = 43.63 mm × 10 px/mm
});

/** Say something to the fake recogniser once it is listening. */
async function sayAloud(page: Page, text: string) {
  await expect.poll(() => page.evaluate((t) => (window as unknown as { __fakeSay: (t: string) => boolean }).__fakeSay(t), text), { timeout: 3000 }).toBe(true);
}

test('voice: spoken answers score the eye; unclear speech re-asks and never scores; "no, X" fixes the last answer', async ({ page }) => {
  await prep(page);
  await setup(page);
  await expect(page.getByTestId('voice-toggle')).toBeChecked();
  await page.getByTestId('eye-start').click();
  await expect(page.locator('main.test')).toHaveAttribute('data-voice', 'on');

  // Unclear: the same E stays, nothing is scored.
  const e = page.getByTestId('optotype');
  await expect(e).toBeVisible();
  const before = await e.getAttribute('data-dir');
  await sayAloud(page, 'hello there');
  await expect(page.getByTestId('voice-status')).toHaveAttribute('data-state', 'unclear');
  await sayAloud(page, 'banana');
  await expect(page.getByTestId('voice-status')).toContainText('tap the arrow');
  await expect(e).toHaveAttribute('data-dir', before!);
  await expect(e).toHaveAttribute('data-line', '6/60');

  // Wrong on purpose, then "no, <right answer>": the 6/60 E is re-scored, so the probe moves on to 6/36.
  const wrong = before === 'up' ? 'down' : 'up';
  await sayAloud(page, wrong);
  await expect(page.getByTestId('voice-status')).toContainText(`Heard: ${wrong[0].toUpperCase()}`);
  await expect(e).toHaveAttribute('data-line', '6/60'); // a miss at 6/60 starts the full 6/60 line
  await sayAloud(page, `no, ${before}`);
  await expect(page.getByTestId('voice-status')).toContainText('Changed to');
  await expect(e).toHaveAttribute('data-line', '6/36');

  // Answer the rest by voice down to 6/9.
  for (let i = 0; i < 80; i++) {
    if (!(await e.isVisible().catch(() => false))) {
      await page.waitForTimeout(80);
      if (!(await e.isVisible().catch(() => false))) break;
    }
    const dir = await e.getAttribute('data-dir');
    const line = (await e.getAttribute('data-line'))!;
    const now = () => page.evaluate(() => { const o = document.querySelector('[data-testid=optotype]'); return o ? `${o.getAttribute('data-line')}|${o.getAttribute('data-dir')}` : ''; });
    const key = await now();
    await sayAloud(page, downTo('6/9')(line) ? dir! : "can't see");
    await expect.poll(now).not.toBe(key);
  }
  await expect(page.getByTestId('eye-start')).toBeVisible(); // left eye cover screen
  await page.getByTestId('eye-start').click();
  await answerEye(page, downTo('6/9')); // tap still works alongside voice
  await expect(page.getByTestId('res-right')).toContainText('6/9');
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'green');
});

test('voice off: no listening, taps only', async ({ page }) => {
  await prep(page);
  await setup(page);
  await page.getByTestId('voice-toggle').uncheck();
  await page.getByTestId('eye-start').click();
  await expect(page.locator('main.test')).toHaveAttribute('data-voice', 'off');
  expect(await page.evaluate(() => (window as unknown as { __recStarts: number }).__recStarts)).toBe(0);
});

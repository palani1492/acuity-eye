import { test, expect, type Page } from './test';
import { silence } from './silence';
import { fakeRecognition } from './fake-rec';

/** Preview chart types: Sloan letters and four pictures. The tumbling E stays the default (check.spec.ts covers it). */

type Chart = 'letters' | 'pictures' | null;

async function prep(page: Page, chart: Chart = null) {
  await silence(page);
  await fakeRecognition(page);
  await page.route('**/api/config', (r) => r.fulfill({ json: { stt: false } }));
  await page.addInitScript((c) => {
    (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance = undefined;
    if (!localStorage.getItem('eyecheck.settings')) localStorage.setItem('eyecheck.settings', JSON.stringify(c ? { lang: 'en', chart: c } : { lang: 'en' }));
  }, chart);
}

const ORDER = ['6/60', '6/36', '6/24', '6/18', '6/12', '6/9', '6/6'];
const downTo = (finest: string) => (line: string) => ORDER.indexOf(line) <= ORDER.indexOf(finest);

/** Answer every symbol by tapping its key; `see(line)` decides whether this observer reads that line. */
async function answerEye(page: Page, see: (line: string) => boolean) {
  for (let i = 0; i < 80; i++) {
    const e = page.getByTestId('optotype');
    if (!(await e.isVisible().catch(() => false))) {
      await page.waitForTimeout(60);
      if (!(await e.isVisible().catch(() => false))) return;
    }
    const sym = await e.getAttribute('data-dir');
    const line = (await e.getAttribute('data-line'))!;
    await page.locator(`.pad [data-answer="${see(line) ? sym : 'cantsee'}"]`).click();
  }
  throw new Error('eye test did not end');
}

const FLAG_KEYS = ['sudden', 'curtain', 'pain', 'injury', 'diabetes'] as const;
async function finishChecks(page: Page) {
  await page.getByTestId('near-skip').click();
  for (const k of FLAG_KEYS) {
    await page.waitForURL(new RegExp(`#/check/flags-${k}$`));
    await page.getByTestId('flag-no').click();
  }
  await page.getByTestId('extra-skip').click();
}

async function setup(page: Page, name = 'Amma', age = '54') {
  await page.goto('/?fast=1&seed=7');
  await page.getByTestId('start').click();
  await page.getByTestId('name').fill(name);
  await page.getByTestId('age').fill(age);
  await page.getByTestId('who-next').click();
  await expect(page.getByTestId('card-box')).toBeVisible();
  await page.getByTestId('card-done').click();
  await page.getByTestId('dist-ready').click();
}

test('letters: pick the chart on the home screen, tap a 10-letter keypad, finish a run; no preview label, the result can be green', async ({ page }) => {
  await prep(page);
  await page.goto('/?fast=1&seed=7');
  await expect(page.getByTestId('chart-preview')).toBeHidden();
  await page.getByTestId('chart-pick').locator('summary').click();
  await page.getByTestId('chart-select').selectOption('letters');
  await expect(page.getByTestId('chart-preview')).toBeHidden(); // letters are a full chart now

  await setup(page);
  for (const _ of [0, 1]) {
    await page.getByTestId('eye-start').click();
    const pad = page.getByTestId('pad');
    await expect(pad).toHaveAttribute('data-chart', 'letters');
    await expect(pad.locator('.sym')).toHaveCount(10);
    await expect(pad.locator('.sym')).toHaveText(['C', 'D', 'H', 'K', 'N', 'O', 'R', 'S', 'V', 'Z']);
    await expect(pad.locator('.arrow')).toHaveCount(0);
    await expect(page.getByTestId('preview-chip')).toHaveCount(0);
    await expect(page.getByTestId('optotype')).toHaveAttribute('data-symbol', /^[CDHKNORSVZ]$/);
    await answerEye(page, downTo('6/6'));
  }
  await finishChecks(page);
  await expect(page.getByTestId('res-right')).toContainText('6/6'); // the line is shown
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'green'); // Sloan letters score like the E
  await expect(page.getByTestId('preview-note')).toHaveCount(0);
});

test('letters: the symbol is drawn at the same physical size as the E, and spoken letter names answer', async ({ page }) => {
  await prep(page, 'letters');
  // Set after load: Linux WebKit can report another pixel ratio inside an init script (the app then asks for the card).
  await page.goto('/?fast=1&seed=7');
  await page.evaluate(() => localStorage.setItem('eyecheck.calibration', JSON.stringify({ pxPerMm: 7, dpr: window.devicePixelRatio, at: '' })));
  await page.goto('/?fast=1&seed=7');
  await page.getByTestId('start').click();
  await page.getByTestId('who-next').click();
  await page.getByTestId('dist-ready').click();
  await page.getByTestId('eye-start').click();
  const e = page.getByTestId('optotype');
  // The symbol's own 5x5 box (inside the crowding frame when one fits). 6/60 at 3 m at 7 px/mm = 305.4 px; the stroke snaps
  // to whole device pixels (screenfit.ts), same as the E.
  const dpr = await page.evaluate(() => window.devicePixelRatio);
  // The 5x5 symbol box from the outer SVG's size and viewBox (browsers measure a nested <svg> by its ink, not its box).
  const box = await e.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const vb = (el as unknown as SVGSVGElement).viewBox.baseVal;
    return { width: (r.width * 5) / vb.width, height: (r.height * 5) / vb.height };
  });
  const want = (Math.round((305.41 / 5) * dpr) * 5) / dpr;
  expect(box.height).toBeCloseTo(want, 0);
  expect(box.width).toBeCloseTo(want, 0);
  await expect(page.locator('main.test')).toHaveAttribute('data-voice', 'on');
  const SAY: Record<string, string> = { C: 'see', D: 'dee', H: 'aitch', K: 'kay', N: 'en', O: 'oh', R: 'aar', S: 'ess', V: 'vee', Z: 'zed' };
  for (let i = 0; i < 3; i++) {
    const sym = (await e.getAttribute('data-dir'))!;
    const before = await e.getAttribute('data-trial');
    await expect.poll(() => page.evaluate((t) => (window as unknown as { __fakeSay: (t: string) => boolean }).__fakeSay(t), SAY[sym]), { timeout: 3000 }).toBe(true);
    await expect(page.getByTestId('voice-status')).toContainText(`Heard: ${sym}`);
    await expect.poll(() => e.getAttribute('data-trial')).not.toBe(before);
  }
  // A mis-heard letter ("Yes" for S) still lands on a letter and scores; it never re-asks.
  const t0 = await e.getAttribute('data-trial');
  await expect.poll(() => page.evaluate(() => (window as unknown as { __fakeSay: (t: string) => boolean }).__fakeSay('Yes'))).toBe(true);
  await expect(page.getByTestId('voice-status')).toContainText('Heard: S');
  await expect(page.getByTestId('voice-status')).not.toHaveAttribute('data-state', 'unclear');
  await expect.poll(() => e.getAttribute('data-trial')).not.toBe(t0);
  // Unclear speech never scores.
  const sym = await e.getAttribute('data-dir');
  const trial = await e.getAttribute('data-trial');
  await expect.poll(() => page.evaluate(() => (window as unknown as { __fakeSay: (t: string) => boolean }).__fakeSay('banana'))).toBe(true);
  await expect(page.getByTestId('voice-status')).toHaveAttribute('data-state', 'unclear');
  await expect(e).toHaveAttribute('data-dir', sym!);
  await expect(e).toHaveAttribute('data-trial', trial!);
});

test('pictures: a 4-picture keypad, no listening, a run by taps; amber at best', async ({ page }) => {
  await prep(page, 'pictures');
  await setup(page, 'Tara', '5');
  for (const _ of [0, 1]) {
    await page.getByTestId('eye-start').click();
    const pad = page.getByTestId('pad');
    await expect(pad).toHaveAttribute('data-chart', 'pictures');
    await expect(pad.locator('.sym')).toHaveCount(4);
    await expect(pad.locator('.sym')).toHaveText(['House', 'Ball', 'Square', 'Heart']);
    await expect(pad.locator('.sym svg')).toHaveCount(4);
    await expect(page.locator('main.test')).toHaveAttribute('data-voice', 'off');
    await expect(page.getByTestId('preview-chip')).toContainText('Preview — not yet validated');
    expect(await page.evaluate(() => (window as unknown as { __recStarts: number }).__recStarts)).toBe(0);
    await answerEye(page, downTo('6/9'));
  }
  await finishChecks(page);
  await expect(page.getByTestId('res-right')).toContainText('6/9');
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'amber');
  await expect(page.getByTestId('preview-note')).toContainText('Preview chart: confirm with an eye check.');
  await expect(page.getByTestId('counsel')).toHaveCount(0); // no glasses advice from a capped pass
});

test('pictures in the screener: summary is for information, the CSV is marked preview', async ({ page }) => {
  await prep(page, 'pictures');
  await page.goto('/?fast=1&seed=7');
  await page.getByTestId('screener').click();
  await expect(page.getByTestId('chart-select')).toHaveValue('pictures');
  await page.getByTestId('line-6-9').check();
  await page.getByTestId('scr-start').click();
  await page.getByTestId('card-done').click();
  await page.getByTestId('dist-ready').click();
  await page.getByTestId('name').fill('Ravi');
  await page.getByTestId('scr-test').click();
  for (const eye of ['right', 'left']) {
    await page.waitForURL(new RegExp(`#/check/p1-cover-${eye}$`));
    await page.getByTestId('eye-start').click();
    await expect(page.getByTestId('pad')).toHaveAttribute('data-chart', 'pictures');
    await expect(page.getByTestId('optotype')).toHaveAttribute('data-line', '6/9');
    await answerEye(page, downTo('6/6'));
  }
  await page.getByTestId('scr-finish').click();
  await expect(page.getByTestId('scr-summary')).toHaveClass(/amber/);
  await expect(page.getByTestId('preview-note')).toContainText('Preview chart: confirm with an eye check.');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('scr-csv').click()]);
  const csv = await (await import('node:fs/promises')).readFile((await dl.path())!, 'utf8');
  expect(csv).toContain('pictures (preview, confirm with an eye check)');
});

test('default chart is unchanged: the E with arrow keys, no preview labels; the sample run still plays', async ({ page }) => {
  await prep(page);
  await setup(page);
  await page.getByTestId('eye-start').click();
  await expect(page.locator('.pad .arrow')).toHaveCount(4);
  await expect(page.getByTestId('pad')).not.toHaveAttribute('data-chart', /.+/);
  await expect(page.getByTestId('preview-chip')).toHaveCount(0);
  await expect(page.getByTestId('optotype')).toHaveAttribute('data-dir', /^(up|down|left|right)$/);
});

test("the judges' sample run uses the E even when letters are stored", async ({ page }) => {
  await prep(page, 'letters');
  await page.goto('/?sample=1&fast=1');
  await expect(page.getByTestId('optotype')).toHaveAttribute('data-dir', /^(up|down|left|right)$/, { timeout: 20_000 });
  await expect(page.getByTestId('preview-chip')).toHaveCount(0);
});

for (const vp of [{ width: 1067, height: 540 }, { width: 440, height: 956 }]) {
  test(`letters keypad fits ${vp.width}x${vp.height}`, async ({ page }) => {
    await prep(page, 'letters');
    await page.setViewportSize(vp);
    await setup(page);
    await page.getByTestId('eye-start').click();
    const pad = (await page.getByTestId('pad').boundingBox())!;
    expect(pad.y + pad.height).toBeLessThanOrEqual(vp.height);
    expect(pad.x).toBeGreaterThanOrEqual(0);
    expect(pad.x + pad.width).toBeLessThanOrEqual(vp.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: test.info().outputPath(`letters-${vp.width}.png`) });
  });
}

test('cover screen: pick Letters or E right before the first eye; the pick is saved and used', async ({ page }) => {
  await prep(page);
  await setup(page);
  const seg = page.getByTestId('chart-seg');
  await expect(seg).toBeVisible();
  await expect(page.getByTestId('chart-e')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('chart-letters').click();
  await expect(page.getByTestId('chart-letters')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('eye-how')).toContainText('Read each letter');
  await page.getByTestId('eye-start').click();
  await expect(page.getByTestId('pad')).toHaveAttribute('data-chart', 'letters');
  await expect(page.getByTestId('optotype')).toHaveAttribute('data-symbol', /^[CDHKNORSVZ]$/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('eyecheck.settings')!).chart)).toBe('letters');
});

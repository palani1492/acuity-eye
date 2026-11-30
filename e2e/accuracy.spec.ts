import { test, expect, type Page } from './test';
import { silence } from './silence';
import { fakeRecognition } from './fake-rec';

async function prep(page: Page) {
  await silence(page);
  await fakeRecognition(page);
  await page.route('**/api/config', (r) => r.fulfill({ json: { stt: false } }));
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance = undefined;
    if (!localStorage.getItem('eyecheck.settings')) localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'en' }));
  });
}

/** Answer every E. `right(line, n)`: does the n-th E shown on that line (0 = the first, the probe) get answered right? */
async function answerEye(page: Page, right: (line: string, n: number) => boolean) {
  const shown = new Map<string, number>();
  for (let i = 0; i < 80; i++) {
    const e = page.getByTestId('optotype');
    if (!(await e.isVisible().catch(() => false))) {
      await page.waitForTimeout(60);
      if (!(await e.isVisible().catch(() => false))) return;
    }
    const dir = await e.getAttribute('data-dir');
    const line = (await e.getAttribute('data-line'))!;
    const n = shown.get(line) ?? 0;
    shown.set(line, n + 1);
    await page.locator(`.pad [data-answer="${right(line, n) ? dir : 'cantsee'}"]`).click();
  }
  throw new Error('eye test did not end');
}

const ORDER = ['6/60', '6/36', '6/24', '6/18', '6/12', '6/9', '6/6'];
const perfect = () => true;
/** Sees down to 6/12 exactly; at 6/12 answers the 6th E... pattern R (probe), R, W, W, R, R: passes on the fifth E with two wrong answers. */
const shakyAt612 = (line: string, n: number) => ORDER.indexOf(line) < ORDER.indexOf('6/12') || (line === '6/12' && n !== 2 && n !== 3);

async function setup(page: Page, query = '?fast=1&seed=7') {
  await page.goto(`/${query}`);
  await page.getByTestId('start').click();
  await page.getByTestId('name').fill('Amma');
  await page.getByTestId('age').fill('54');
  await page.getByTestId('who-next').click();
  await expect(page.getByTestId('card-box')).toBeVisible();
  await page.getByTestId('card-done').click();
  await page.getByTestId('dist-ready').click();
}
async function finishChecks(page: Page) {
  await page.getByTestId('near-skip').click();
  for (const k of ['sudden', 'curtain', 'pain', 'injury', 'diabetes']) {
    await page.waitForURL(new RegExp(`#/check/flags-${k}$`));
    await page.getByTestId('flag-no').click();
  }
  await page.getByTestId('extra-skip').click();
}

test('every E on the test screen has its crowding frame, and the E itself is not shrunk', async ({ page }) => {
  await prep(page);
  await setup(page);
  await page.getByTestId('eye-start').click();
  const e = page.getByTestId('optotype');
  await expect(e).toBeVisible();
  await expect(e.getByTestId('crowd-frame')).toHaveCount(1);
  // DOM rect, not locator.boundingBox(): Playwright's WebKit box for an SVG <rect> is too big (518 vs 407 px).
  const frame = await e.getByTestId('crowd-frame').evaluate((el) => el.getBoundingClientRect().toJSON() as { x: number; width: number });
  const letter = (await e.locator('path.e').boundingBox())!;
  expect(frame.width).toBeGreaterThan(letter.width * 1.35); // gap + line round the E (2.4x when it fits, at least 1.4x)
  // 6/60 at 3 m is 43.63 mm; the default card size is 4.5 px/mm (laptop) or 6.3 (phone), snapped to whole pixels.
  const mm = letter.height / (await page.evaluate(() => (JSON.parse(localStorage.getItem('eyecheck.calibration') ?? '{"pxPerMm":0}').pxPerMm as number)));
  expect(mm).toBeGreaterThan(43.63 * 0.99);
  expect(mm).toBeLessThan(43.63 * 1.01);
  // The frame does not leave the screen.
  const vp = page.viewportSize()!;
  expect(frame.x).toBeGreaterThanOrEqual(-0.5);
  expect(frame.x + frame.width).toBeLessThanOrEqual(vp.width + 0.5);
});

test('borderline: a shaky pass is amber with "check this eye again"; re-running that eye replaces the result', async ({ page }) => {
  await prep(page);
  await setup(page);
  await page.getByTestId('eye-start').click();
  await answerEye(page, shakyAt612);
  await page.getByTestId('eye-start').click();
  await answerEye(page, perfect);
  await finishChecks(page);
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'amber');
  await expect(page.getByTestId('light')).toContainText('Borderline: check this eye again');
  await expect(page.getByTestId('res-right')).toContainText('6/12');
  await expect(page.getByTestId('edge-right')).toHaveText('Borderline');
  await expect(page.getByTestId('retest-left')).toHaveCount(0);
  await expect(page.locator('.where')).toHaveCount(0); // not the glasses/hospital advice
  // Re-run only the right eye, perfectly this time.
  await page.getByTestId('retest-right').click();
  await page.getByTestId('eye-start').click();
  await answerEye(page, perfect);
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'green');
  await expect(page.getByTestId('res-right')).toContainText('6/6');
  await expect(page.getByTestId('retest-right')).toHaveCount(0);
  await expect(page.getByTestId('res-left')).toContainText('6/6');
});

test('a borderline result in a shared link stays amber and has no retest button', async ({ page }) => {
  await prep(page);
  await setup(page);
  await page.getByTestId('eye-start').click();
  await answerEye(page, shakyAt612);
  await page.getByTestId('eye-start').click();
  await answerEye(page, perfect);
  await finishChecks(page);
  const href = await page.getByTestId('share-wa').getAttribute('href');
  const link = decodeURIComponent(href!.split('text=')[1]).match(/https?:\/\/\S+#\/r\/\S+/)![0];
  await page.goto(link.replace(/^https?:\/\/[^/]+/, ''));
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'amber');
  await expect(page.getByTestId('edge-right')).toBeVisible();
  await expect(page.getByTestId('retest-right')).toHaveCount(0);
});

test('screen limit: a screen too coarse for 6/6 ends the chart at 6/9 and says "or better"', async ({ page }) => {
  await prep(page);
  // 2 device px per mm (about 51 ppi): the 6/6 stroke at 3 m is 1.75 device px, under the 2 px limit.
  // Set after the page loads: Linux WebKit can report a different pixel ratio inside an init script, and a stale ratio
  // sends the app back to the card screen.
  await page.goto('/?fast=1&seed=7');
  await page.evaluate(() => localStorage.setItem('eyecheck.calibration', JSON.stringify({ pxPerMm: 2 / window.devicePixelRatio, dpr: window.devicePixelRatio, at: '' })));
  await page.goto('/?fast=1&seed=7');
  await page.getByTestId('start').click();
  await page.getByTestId('who-next').click();
  await page.getByTestId('dist-ready').click();
  const seen = new Set<string>();
  for (const _ of [0, 1]) {
    await page.getByTestId('eye-start').click();
    await answerEye(page, (line) => (seen.add(line), true));
  }
  expect([...seen].sort()).toEqual(ORDER.slice(0, 6).sort()); // 6/6 was never shown
  await finishChecks(page);
  await expect(page.getByTestId('res-right')).toContainText('6/9');
  await expect(page.getByTestId('limited-right')).toHaveText("6/9 or better (screen can't show smaller)");
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'green');
});

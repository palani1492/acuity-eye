import { readFileSync } from 'node:fs';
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
const FLAG_KEYS = ['sudden', 'curtain', 'pain', 'injury', 'diabetes'] as const;

async function finishChecks(page: Page) {
  await page.getByTestId('near-skip').click();
  for (const k of FLAG_KEYS) {
    await page.waitForURL(new RegExp(`#/check/flags-${k}$`));
    await page.getByTestId('flag-no').click();
  }
  await page.getByTestId('extra-skip').click();
}

/** One full check for `name`; `right`/`left` = finest line seen. First run also does the card calibration. */
async function runCheck(page: Page, name: string, age: string, right: string, left: string, first: boolean) {
  await page.goto('/?fast=1&seed=7');
  await page.getByTestId('start').click();
  await page.getByTestId('name').fill(name);
  await page.getByTestId('age').fill(age);
  await page.getByTestId('who-next').click();
  if (first) {
    await expect(page.getByTestId('card-box')).toBeVisible();
    await page.getByTestId('card-done').click();
  }
  await expect(page.getByTestId('dist-title')).toBeVisible();
  await page.getByTestId('dist-ready').click();
  for (const finest of [right, left]) {
    await page.getByTestId('eye-start').click();
    await answerEye(page, downTo(finest));
  }
  await finishChecks(page);
  await expect(page.getByTestId('light')).toBeVisible();
}

const eye = (line: string | null, logmar: number, pin?: { line: string; logmar: number }) => ({ line, logmar, trials: 10, ...(pin ? { pinhole: { ...pin, trials: 10 } } : {}) });

async function seed(page: Page, key: string, value: unknown) {
  await page.goto('/');
  await page.evaluate(([k, v]) => localStorage.setItem(`eyecheck.${k}`, JSON.stringify(v)), [key, value] as const);
}

test('two checks for the same person show the trend, sparkline and the 2-line drop flag', async ({ page }) => {
  test.setTimeout(90_000); // runs full checks; WebKit/CI runners are slow
  await prep(page);
  await runCheck(page, 'Amma', '54', '6/6', '6/9', true);
  await expect(page.getByTestId('trend')).toHaveCount(0); // first check: nothing to compare
  await runCheck(page, 'amma', '54', '6/12', '6/9', false);
  await expect(page.getByTestId('trend')).toBeVisible();
  await expect(page.getByTestId('trend-right')).toContainText('Right eye: 6/6 → 6/12 since');
  await expect(page.getByTestId('trend-right')).toContainText('2 lines worse');
  await expect(page.getByTestId('trend-left')).toContainText('Left eye: 6/9, same as');
  await expect(page.getByTestId('trend-right').locator('svg.spark')).toHaveAttribute('data-points', '2');
  await expect(page.getByTestId('trend-flag')).toContainText('Worse than last time');
  // One person with two checks, not two people.
  await page.getByRole('link', { name: '‹ Home' }).click();
  await expect(page.getByTestId('person')).toHaveCount(1);
  await expect(page.getByTestId('person-trend').first()).toContainText('Right eye: 6/6 → 6/12');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('eyecheck.people')!));
  expect(stored[0].history).toHaveLength(2);
});

test('an old single-result save still opens and joins the history', async ({ page }) => {
  await prep(page);
  await seed(page, 'people', [{ id: 'old1', name: 'Appa', age: 60, at: '2026-06-12T10:00:00.000Z', distanceMm: 2000, right: eye('6/9', 0.18), left: eye('6/9', 0.18) }]);
  await page.goto('/#/result/old1');
  await expect(page.getByTestId('res-right')).toContainText('6/9');
  await expect(page.getByTestId('trend')).toHaveCount(0);
});

test('referral slip: print layout shows only the slip, with a QR code', async ({ page }) => {
  await prep(page);
  await seed(page, 'people', [{ id: 's1', name: 'Amma', age: 54, at: '2026-11-20T10:00:00.000Z', distanceMm: 3000, right: eye('6/24', 0.6, { line: '6/9', logmar: 0.18 }), left: eye('6/6', 0), near: { n: 8, trials: 6 }, flags: { diabetes: true } }]);
  await page.goto('/#/result/s1');
  await expect(page.getByTestId('slip-print')).toBeVisible();
  await expect(page.getByTestId('slip')).toBeHidden(); // not on screen
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByTestId('slip')).toBeVisible();
  await expect(page.locator('#app')).toBeHidden();
  await expect(page.getByTestId('slip-print')).toBeHidden();
  await expect(page.getByTestId('slip-qr').locator('svg.qr')).toBeVisible();
  const slip = page.getByTestId('slip');
  await expect(slip).toContainText('Amma');
  await expect(slip).toContainText('6/24');
  await expect(slip).toContainText('Sees better through a pinhole');
  await expect(slip).toContainText('Has diabetes');
  await expect(slip).toContainText('Screening only, not a prescription.');
  // The QR carries the share link: a version-sized matrix, and the slip names the app link.
  expect(Number(await slip.locator('svg.qr').getAttribute('data-modules'))).toBeGreaterThanOrEqual(21);
  // A5 fits: the slip is shorter than the A5 page height (210 mm = ~794 px) at print width (148 mm = ~560 px).
  await page.setViewportSize({ width: 560, height: 794 });
  expect((await slip.boundingBox())!.height).toBeLessThan(794);
});

test('slip is in the chosen language with English headings for the clinic', async ({ page }) => {
  await prep(page);
  await page.addInitScript(() => localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'ta' })));
  await seed(page, 'people', [{ id: 's2', name: 'Amma', age: 54, at: '2026-11-20T10:00:00.000Z', distanceMm: 3000, right: eye('6/24', 0.6), left: eye('6/6', 0) }]);
  await page.goto('/#/result/s2');
  await page.emulateMedia({ media: 'print' });
  const slip = page.getByTestId('slip');
  await expect(slip).toContainText('Right eye');
  await expect(slip).toContainText('What to do and where');
  await expect(slip).toContainText('கண்'); // Tamil body text
});

test('Did you go? follows up a day later: Not yet offers reminder and slip, Yes asks about glasses', async ({ page }) => {
  await prep(page);
  await page.clock.setFixedTime(new Date('2026-12-03T09:00:00Z'));
  await seed(page, 'people', [
    { id: 'f1', name: 'Amma', age: 54, at: '2026-12-01T09:00:00.000Z', distanceMm: 3000, right: eye('6/24', 0.6, { line: '6/9', logmar: 0.18 }), left: eye('6/6', 0) },
    { id: 'f2', name: 'Appa', age: 60, at: '2026-12-03T08:00:00.000Z', distanceMm: 3000, right: eye('6/24', 0.6), left: eye('6/6', 0) }, // an hour ago
  ]);
  await page.goto('/');
  await expect(page.getByTestId('followup')).toHaveCount(1); // only Amma, two days ago
  await expect(page.getByTestId('followup')).toContainText('Did Amma see an eye doctor?');
  await page.getByTestId('fu-notyet').click();
  await expect(page.getByTestId('fu-remind')).toBeVisible();
  await expect(page.getByTestId('fu-slip')).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('fu-remind').click()]);
  expect(dl.suggestedFilename()).toMatch(/^eye-recheck-.*\.ics$/);
  // Saved on the person; their card on the result screen offers it any time, and Yes asks about glasses.
  await page.goto('/#/result/f2'); // 1 hour ago: the card is on the result screen anyway
  await page.getByTestId('fu-went').click();
  await expect(page.getByTestId('fu-status')).toContainText('Appa saw an eye doctor');
  await page.getByTestId('fu-glasses-yes').click();
  await expect(page.getByTestId('followup')).toContainText('Glasses given.');
  const people = await page.evaluate(() => JSON.parse(localStorage.getItem('eyecheck.people')!));
  expect(people.find((p: { id: string }) => p.id === 'f1').followUp.status).toBe('not-yet');
  expect(people.find((p: { id: string }) => p.id === 'f2').followUp).toMatchObject({ status: 'went', glasses: true });
  await page.goto('/');
  await expect(page.getByTestId('followup')).toHaveCount(0); // both answered just now, so neither is asked again until a day passes
});

test('screener class summary counts referred, went, not yet', async ({ page }) => {
  await prep(page);
  await seed(page, 'screens', [
    {
      id: 'c1', group: 'Class 3A', passLine: '6/9', distanceMm: 3000, at: '2026-11-20T09:00:00.000Z',
      people: [
        { name: 'Arjun', age: 8, right: true, left: true },
        { name: 'Bala', age: 8, right: false, left: true },
        { name: 'Chitra', age: 9, right: false, left: false },
        { name: 'Divya', age: 9, right: true, left: false },
      ],
    },
  ]);
  await page.goto('/#/screen/c1');
  await expect(page.getByTestId('scr-follow')).toContainText('Referred 3 · went 0 · booked 0 · not yet 3');
  const rows = page.getByTestId('roster-row');
  await rows.nth(0).getByTestId('scr-fu-went').click();
  await rows.nth(1).getByTestId('scr-fu-booked').click();
  await expect(page.getByTestId('scr-follow')).toContainText('Referred 3 · went 1 · booked 1 · not yet 1');
  await page.reload();
  await expect(page.getByTestId('scr-follow')).toContainText('went 1 · booked 1 · not yet 1');
});

test('cataract-style view appears when the pinhole did not help, with honest labels; other-eye examples sit in a disclosure', async ({ page }) => {
  await prep(page);
  await seed(page, 'people', [{ id: 'k1', name: 'Appa', age: 66, at: '2026-11-20T10:00:00.000Z', distanceMm: 3000, right: eye('6/36', 0.78, { line: '6/36', logmar: 0.78 }), left: eye('6/6', 0) }]);
  await page.goto('/#/result/k1');
  await expect(page.getByTestId('sim-cataract')).toBeVisible();
  await expect(page.getByTestId('sim-cataract')).toContainText('Cataract-style view');
  await expect(page.getByTestId('sim-cataract-box')).toContainText('not a diagnosis');
  await expect(page.getByTestId('sim-cataract').locator('svg')).toHaveAttribute('data-cataract', '1');
  await expect(page.getByTestId('sim-tunnel')).toBeHidden();
  await page.getByTestId('sim-other').locator('summary').click();
  await expect(page.getByTestId('sim-tunnel')).toBeVisible();
  await expect(page.getByTestId('sim-blot')).toBeVisible();
  await expect(page.getByTestId('sim-other')).toContainText('general examples, not Appa');
});

test('no cataract view for a young person whose pinhole fixed it', async ({ page }) => {
  await prep(page);
  await seed(page, 'people', [{ id: 'k2', name: 'Meena', age: 12, at: '2026-11-20T10:00:00.000Z', distanceMm: 3000, right: eye('6/24', 0.6, { line: '6/9', logmar: 0.18 }), left: eye('6/6', 0) }]);
  await page.goto('/#/result/k2');
  await expect(page.getByTestId('sim')).toBeVisible();
  await expect(page.getByTestId('sim-cataract')).toHaveCount(0);
});

test('For clinics: downloads a FHIR R4 bundle with first name only', async ({ page }) => {
  await prep(page);
  await seed(page, 'people', [{ id: 'h1', name: 'Amma Kumar', age: 54, at: '2026-11-20T10:00:00.000Z', distanceMm: 3000, right: eye('6/12', 0.3), left: eye('6/6', 0), near: { n: 6, trials: 6 } }]);
  await page.goto('/#/result/h1');
  await expect(page.getByTestId('fhir-download')).toBeHidden();
  await page.getByTestId('more-tools').locator('> summary').click();
  await page.getByTestId('clinic').locator('summary').click();
  await expect(page.getByTestId('clinic')).toContainText('Export, not integration');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('fhir-download').click()]);
  expect(dl.suggestedFilename()).toBe('eye-record-2026-11-20.json');
  const path = await dl.path();
  const body = JSON.parse(readFileSync(path!, 'utf8'));
  expect(body.resourceType).toBe('Bundle');
  expect(body.entry.some((e: { resource: { code?: { coding?: { code: string }[] } } }) => e.resource.code?.coding?.[0].code === '98505-1')).toBe(true);
  expect(JSON.stringify(body)).not.toContain('Kumar');
});

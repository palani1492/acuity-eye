import { test, expect, hush, type Page } from './test';
import { silence } from './silence';
import { fakeRecognition } from './fake-rec';

async function prep(page: Page) {
  await silence(page);
  await fakeRecognition(page);
  // These tests drive the browser recogniser; pin it even when the server has a Sarvam key (live runs).
  await page.route('**/api/config', (r) => r.fulfill({ json: { stt: false } }));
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
const NEAR = ['N24', 'N18', 'N12', 'N10', 'N8', 'N6', 'N5'];
const nearTo = (finest: string) => (line: string) => NEAR.indexOf(line) <= NEAR.indexOf(finest);

const FLAG_KEYS = ['sudden', 'curtain', 'pain', 'injury', 'diabetes'] as const;
/** Answer one yes/no question screen by tap, waiting for that exact screen first. */
async function tapYesNo(page: Page, step: string, prefix: string, yes: boolean) {
  await page.waitForURL(new RegExp(`#/check/${step}$`));
  await page.getByTestId(`${prefix}-${yes ? 'yes' : 'no'}`).click();
}
async function flags(page: Page, yes: Partial<Record<(typeof FLAG_KEYS)[number], boolean>> = {}) {
  for (const k of FLAG_KEYS) {
    await tapYesNo(page, `flags-${k}`, 'flag', !!yes[k]);
  }
}
/** After both eyes: skip the reading check, answer "no" to every red flag, skip the extras. */
async function finishChecks(page: Page) {
  await page.getByTestId('near-skip').click();
  for (const k of FLAG_KEYS) await tapYesNo(page, `flags-${k}`, 'flag', false);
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
  await finishChecks(page);
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'green');
  await expect(page.getByTestId('res-right')).toContainText('6/6');
  await expect(page.getByTestId('res-left')).toContainText('6/6');
  await expect(page.getByTestId('sim')).toHaveCount(0); // everything passes: no panel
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
  await finishChecks(page);
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'amber');
  await expect(page.getByTestId('res-right')).toContainText('6/24');
  await expect(page.getByTestId('res-right')).toContainText('with pinhole: 6/9');
  await expect(page.getByTestId('sim-after')).toContainText('With glasses');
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
  await finishChecks(page);
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'red');
  await expect(page.getByTestId('res-left')).toContainText('worse than 6/60');
  await expect(page.getByTestId('sim-after')).toContainText("After an eye doctor's care");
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
  // Set after load: Linux WebKit can report another pixel ratio inside an init script (the app then asks for the card).
  await page.goto('/?fast=1');
  await page.evaluate(() => localStorage.setItem('eyecheck.calibration', JSON.stringify({ pxPerMm: 7, dpr: window.devicePixelRatio, at: '' })));
  await page.goto('/?fast=1');
  await page.getByTestId('start').click();
  await page.getByTestId('who-next').click();
  await page.getByTestId('dist-ready').click();
  await page.getByTestId('eye-start').click();
  // The E itself (not its crowding frame). 6/60 at 3 m = 43.63 mm × 7 px/mm = 305.4 px (7 px/mm: a real phone; 10 would make a 430 px screen under 50 mm,
  // which the app rejects). The stroke snaps to whole device pixels (screenfit.ts).
  const dpr = await page.evaluate(() => window.devicePixelRatio);
  const box = await page.getByTestId('optotype').locator('path.e').boundingBox();
  expect(box!.height).toBeCloseTo((Math.round((305.41 / 5) * dpr) * 5) / dpr, 0);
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
    const now = () => page.evaluate(() => { const o = document.querySelector('[data-testid=optotype]'); return o ? `${o.getAttribute('data-trial')}|${o.getAttribute('data-line')}` : ''; });
    const key = await now();
    await sayAloud(page, downTo('6/9')(line) ? dir! : "can't see");
    await expect.poll(now).not.toBe(key);
  }
  await expect(page.getByTestId('eye-start')).toBeVisible(); // left eye cover screen
  await page.getByTestId('eye-start').click();
  await answerEye(page, downTo('6/9')); // tap still works alongside voice
  await finishChecks(page);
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

test('reading check, diabetes note and all extra checks reach the result', async ({ page }) => {
  await prep(page);
  await setup(page);
  for (const _ of [0, 1]) {
    await page.getByTestId('eye-start').click();
    await answerEye(page, downTo('6/6'));
  }
  // Reading at 40 cm: the E is sized for N-notation at 40 cm.
  await page.getByTestId('near-start').click();
  await expect(page.getByTestId('optotype')).toHaveAttribute('data-line', 'N24');
  await answerEye(page, nearTo('N8'));
  await flags(page, { diabetes: true });
  await page.getByTestId('extra-start').click();
  // Colour plates: read the demo plate, miss every red-green plate.
  for (let i = 1; i <= 6; i++) {
    await page.waitForURL(new RegExp(`#/check/colour-${i}$`));
    const plate = page.getByTestId('plate');
    const kind = await plate.getAttribute('data-kind');
    const digit = await plate.getAttribute('data-digit');
    await page.getByTestId(kind === 'demo' ? `digit-${digit}` : 'digit-none').click();
  }
  await tapYesNo(page, 'amsler-right', 'amsler', false);
  await tapYesNo(page, 'amsler-left', 'amsler', true);
  await tapYesNo(page, 'dial-right', 'dial', true);
  await tapYesNo(page, 'dial-left', 'dial', false);
  // The extras before ran at reading distance; the red-green letters are drawn for the mark, so the person walks back first.
  await page.waitForURL(/#\/check\/duo-mark$/);
  await expect(page.getByTestId('mark-title')).toContainText('Walk back to your mark, 3 m away');
  await page.getByTestId('mark-start').click();
  // Red-green check: the right eye sees red sharper, the left eye the same. One screen per eye, two halves of equal size.
  await page.waitForURL(/#\/check\/duo-right$/);
  const halves = await page.locator('[data-testid=duo] .duo-half svg').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
  expect(halves).toHaveLength(4);
  expect(new Set(halves.map((v) => Math.round(v))).size).toBe(1);
  await page.getByTestId('duo-red').click();
  await page.waitForURL(/#\/check\/duo-left$/);
  await page.getByTestId('duo-same').click();
  // A wavy Amsler grid turns perfect charts amber.
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'amber');
  await expect(page.getByTestId('light')).toContainText('the grid needs a check');
  await expect(page.getByTestId('res-near')).toContainText('Reading: N8');
  await expect(page.getByTestId('res-near')).toContainText('+2.00'); // age 54
  const notes = page.getByTestId('notes');
  await expect(notes.locator('[data-note=diabetes]')).toContainText('retina check every year');
  await expect(notes.locator('[data-note=colour]')).toContainText('red-green');
  await expect(notes.locator('[data-note=amsler-left]')).toBeVisible();
  await expect(notes.locator('[data-note=amsler-right]')).toHaveCount(0);
  await expect(notes.locator('[data-note=dial-right]')).toBeVisible();
  await expect(notes.locator('[data-note=duo-right]')).toContainText('short-sighted');
  await expect(notes.locator('[data-note=duo-left]')).toContainText('equally sharp');
  // The hint never changes the verdict (still amber from the grid, not from the red-green answer).
  await expect(page.getByTestId('res-right')).toContainText('6/6');
  await expect(page.getByTestId('alt-right')).toHaveText('20/20 · logMAR 0.00');
});

test('a red-flag symptom means go today: red, urgent advice, extras skipped', async ({ page }) => {
  await prep(page);
  await setup(page);
  for (const _ of [0, 1]) {
    await page.getByTestId('eye-start').click();
    await answerEye(page, downTo('6/6'));
  }
  await page.getByTestId('near-skip').click();
  await flags(page, { curtain: true });
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'red');
  await expect(page.getByTestId('light')).toContainText('Go to an eye hospital today');
  await expect(page.getByTestId('extra-start')).toHaveCount(0);
});

test('voice: red-flag questions answered by saying yes / no', async ({ page }) => {
  await prep(page);
  await setup(page);
  for (const _ of [0, 1]) {
    await page.getByTestId('eye-start').click();
    await answerEye(page, downTo('6/6'));
  }
  await page.getByTestId('near-skip').click();
  for (const k of FLAG_KEYS) {
    await page.waitForURL(new RegExp(`#/check/flags-${k}$`));
    await expect(page.locator('main.ask')).toHaveAttribute('data-voice', 'on');
    if (k === 'sudden') {
      await sayAloud(page, 'maybe');
      await expect(page.getByTestId('voice-status')).toHaveAttribute('data-state', 'unclear');
    }
    await sayAloud(page, k === 'diabetes' ? 'yes I do' : 'no');
  }
  await page.getByTestId('extra-start').click();
  await page.waitForURL(/#\/check\/colour-1$/);
  const digit = await page.getByTestId('plate').getAttribute('data-digit');
  await sayAloud(page, `it is ${digit}`);
  await page.waitForURL(/#\/check\/colour-2$/);
});

test('astigmatism dial: every spoke is three parallel lines the same distance apart', async ({ page }) => {
  await prep(page);
  await setup(page);
  for (const _ of [0, 1]) {
    await page.getByTestId('eye-start').click();
    await answerEye(page, downTo('6/6'));
  }
  await page.getByTestId('near-skip').click();
  await flags(page);
  await page.getByTestId('extra-start').click();
  for (let i = 1; i <= 6; i++) {
    await page.waitForURL(new RegExp(`#/check/colour-${i}$`));
    await page.getByTestId('digit-none').click();
  }
  await tapYesNo(page, 'amsler-right', 'amsler', false);
  await tapYesNo(page, 'amsler-left', 'amsler', false);
  await page.waitForURL(/#\/check\/dial-right$/);
  // Spacing between neighbouring parallel lines, measured perpendicular to each spoke, must be equal for all spokes.
  const gaps = await page.evaluate(() => {
    const segs = [...document.querySelectorAll('[data-testid=dial] path')].flatMap((p) =>
      [...p.getAttribute('d')!.matchAll(/M([\d.-]+) ([\d.-]+)L([\d.-]+) ([\d.-]+)/g)].map((m) => m.slice(1).map(Number)),
    );
    const out: number[] = [];
    for (let i = 0; i + 2 < segs.length; i += 1) {
      const [a, b] = [segs[i], segs[i + 2]]; // same spoke half, offsets −d and 0 are 2 segments apart
      const dx = a[2] - a[0], dy = a[3] - a[1], len = Math.hypot(dx, dy);
      if (Math.abs((b[2] - b[0]) * dy - (b[3] - b[1]) * dx) > 0.01 * len * len) continue; // not parallel
      out.push(Math.abs((b[0] - a[0]) * dy - (b[1] - a[1]) * dx) / len);
    }
    return out;
  });
  expect(gaps.length).toBeGreaterThan(20);
  for (const g of gaps) expect(g).toBeCloseTo(2.2, 1);
});

test('family share: WhatsApp text carries a link that opens the result on another phone; calendar has no result', async ({ page, browser }) => {
  await prep(page);
  await setup(page, 'Meena', '9');
  await page.getByTestId('eye-start').click();
  await answerEye(page, downTo('6/24'));
  await page.getByTestId('pin-start').click();
  await answerEye(page, downTo('6/9'));
  await page.getByTestId('eye-start').click();
  await answerEye(page, downTo('6/6'));
  await finishChecks(page);
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'amber');
  await expect(page.getByTestId('counsel')).toContainText('not a weakness');
  await expect(page.getByTestId('recheck')).toContainText('Next check by');

  const href = (await page.getByTestId('share-wa').getAttribute('href'))!;
  expect(href.startsWith('https://wa.me/?text=')).toBe(true);
  const text = decodeURIComponent(href.slice('https://wa.me/?text='.length));
  expect(text).toContain("Meena's eye check");
  expect(text).toContain('Right eye 6/24');
  expect(text).toContain('Screening only, not a prescription.');
  const link = text.match(/(http\S+#\/r\/[A-Za-z0-9_-]+)/)![1];

  // For the eye doctor: clinic notation in English, hints labelled as hints, same result link.
  const doc = decodeURIComponent((await page.getByTestId('share-doctor').getAttribute('href'))!.slice('https://wa.me/?text='.length));
  expect(doc).toContain('RE: 6/24 (logMAR 0.60) | pinhole 6/9 (logMAR 0.18), improved');
  expect(doc).toContain('LE: 6/6 (logMAR 0.00)');
  expect(doc).toContain('Reported warning signs: none');
  expect(doc).toContain(link);

  // The calendar reminder names the person and the date, never the result.
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('share-ics').click()]);
  const ics = await (await import('node:fs/promises')).readFile((await dl.path())!, 'utf8');
  expect(ics).toContain('SUMMARY:Eye re-check: Meena');
  expect(ics).not.toMatch(/6\/\d+|amber|glasses for/i);

  // A different phone: fresh storage, no server involved.
  const other = await browser.newContext();
  await other.addInitScript(hush, { webkit: browser.browserType().name() === 'webkit' });
  const p2 = await other.newPage();
  await prep(p2);
  await p2.goto(link);
  await expect(p2.getByTestId('shared-note')).toBeVisible();
  await expect(p2.getByTestId('res-right')).toContainText('with pinhole: 6/9');
  await expect(p2.getByTestId('light')).toHaveAttribute('data-light', 'amber');
  await p2.reload();
  await expect(p2.getByTestId('res-right')).toContainText('6/24');
  await p2.getByTestId('save-shared').click();
  await p2.getByRole('link', { name: '‹ Home' }).click();
  await expect(p2.getByTestId('person')).toContainText('Meena');
  await p2.goto(link.replace(/#\/r\/.*/, '#/r/broken'));
  await expect(p2.getByTestId('bad-link')).toBeVisible();
  await other.close();
});

test('screener: a class of three, fixed 6/9 line, refer list first, CSV download', async ({ page }) => {
  await prep(page);
  await page.goto('/?fast=1&seed=7');
  await page.getByTestId('screener').click();
  await page.getByTestId('group').fill('Class 5B');
  await page.getByTestId('line-6-9').check();
  await page.getByTestId('scr-start').click();
  await page.getByTestId('card-done').click();
  await page.getByTestId('dist-ready').click();
  const kids: [string, string, string][] = [
    ['Ravi', '6/6', '6/6'], // pass
    ['Meena', '6/18', '6/6'], // right eye refer
    ['Arjun', '6/9', '6/9'], // exactly the line: pass
  ];
  for (const [i, [name, r, l]] of kids.entries()) {
    await page.waitForURL(new RegExp(`#/check/screen-who-${i + 1}$`));
    await page.getByTestId('name').fill(name);
    await page.getByTestId('scr-test').click();
    for (const [eye, finest] of [['right', r], ['left', l]] as const) {
      await page.waitForURL(new RegExp(`#/check/p${i + 1}-cover-${eye}$`));
      await page.getByTestId('eye-start').click();
      // Fixed mode only ever shows the 6/9 line.
      await expect(page.getByTestId('optotype')).toHaveAttribute('data-line', '6/9');
      await answerEye(page, downTo(finest));
    }
  }
  await page.waitForURL(/#\/check\/screen-who-4$/);
  await expect(page.getByTestId('scr-last')).toContainText('Arjun, pass');
  await page.getByTestId('scr-finish').click();
  await expect(page.getByTestId('scr-summary')).toContainText('3 tested · 1 to refer');
  await expect(page.getByTestId('roster-row').first()).toContainText('Meena');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('scr-csv').click()]);
  const csv = await (await import('node:fs/promises')).readFile((await dl.path())!, 'utf8');
  expect(csv).toContain('"Class 5B"');
  expect(csv).toMatch(/"Meena","","refer","pass","refer"/);
  expect(csv.trim().split('\r\n')).toHaveLength(4);
  // Listed under past screenings.
  await page.getByRole('link', { name: '‹ Home' }).click();
  await page.getByTestId('screener').click();
  await expect(page.getByTestId('session')).toContainText('Class 5B · 3');
});

test('sample run: plays a whole check by itself, shows the banner and captions, saves nothing', async ({ page }) => {
  await prep(page);
  await page.goto('/?sample=1&fast=1');
  await expect(page.getByTestId('sample-banner')).toHaveText('Sample run: answers are scripted. Nothing is saved.');
  await expect(page.getByTestId('caption')).toContainText('Amma says: "');
  await expect(page.getByTestId('light')).toHaveAttribute('data-light', 'amber', { timeout: 20_000 });
  await expect(page.getByTestId('sample-banner')).toBeVisible();
  await expect(page.getByTestId('share')).toBeVisible();
  await expect(page.getByTestId('res-right')).toContainText('6/9');
  await expect(page.getByTestId('res-left')).toContainText('6/18');
  await expect(page.getByTestId('res-left')).toContainText('with pinhole: 6/9');
  // The scripted run never lands on a borderline result: no tag, no re-check button.
  await expect(page.locator('[data-testid^="edge-"], [data-testid^="retest-"]')).toHaveCount(0);
  // See what Amma sees: blurred "Now" (6/18), sharp "With glasses" (the pinhole helped).
  await expect(page.getByTestId('sim')).toContainText('See what Amma sees');
  await expect(page.getByTestId('sim-now')).toBeVisible();
  await expect(page.getByTestId('sim-now')).toContainText('Now');
  await expect(page.getByTestId('sim-now').locator('svg')).toHaveAttribute('data-blur', /^[1-9]|^0\.[1-9]/);
  await expect(page.getByTestId('sim-after')).toContainText('With glasses');
  await expect(page.getByTestId('sim-after').locator('svg')).toHaveAttribute('data-blur', '0.00');
  await expect(page.getByTestId('sim-now').locator('feGaussianBlur')).toHaveCount(1);
  await expect(page.getByTestId('sim-after').locator('feGaussianBlur')).toHaveCount(0);
  await expect(page.getByTestId('sim-alt')).toContainText('Picture of a bus');
  await expect(page.getByTestId('sim')).toContainText('Illustration only. Screening, not a diagnosis.');
  await expect(page.getByTestId('sim-colour')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('eyecheck.people'))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('eyecheck.calibration'))).toBeNull();
  await page.getByRole('link', { name: '‹ Home' }).click();
  await expect(page.getByTestId('start')).toBeVisible();
  await expect(page.getByTestId('person')).toHaveCount(0);
  await expect(page.getByTestId('sample-banner')).toHaveCount(0);
  await expect(page.getByTestId('sample')).toHaveAttribute('href', /sample=1/);
});

test('sample run in Tamil shows the Tamil answer words', async ({ page }) => {
  await prep(page);
  await page.goto('/?sample=1&fast=1&lang=ta');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ta');
  await expect(page.getByTestId('caption')).toContainText(/மேலே|கீழே|இடது|வலது|தெரியல/);
  await expect(page.getByTestId('light')).toBeVisible({ timeout: 20_000 });
});

test('screener swipe: a 40 px drag on the E answers like the arrow; short drags are ignored', async ({ page }) => {
  await prep(page);
  await page.goto('/?fast=1&seed=7');
  await page.getByTestId('screener').click();
  await page.getByTestId('line-6-9').check();
  await page.getByTestId('scr-start').click();
  await page.getByTestId('card-done').click();
  await page.getByTestId('dist-ready').click();
  await page.getByTestId('scr-test').click();
  await page.getByTestId('eye-start').click();
  await expect(page.getByTestId('swipe-hint')).toHaveText('Swipe the way the child points, or tap an arrow');
  const stage = page.getByTestId('stage');
  const box = (await stage.boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const drag = async (dx: number, dy: number) => {
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + dx / 2, cy + dy / 2);
    await page.mouse.move(cx + dx, cy + dy);
    await page.mouse.up();
  };
  const e = page.getByTestId('optotype');
  // Too short: nothing is answered, the same E stays.
  const trial0 = await e.getAttribute('data-trial');
  await drag(20, 3);
  await page.waitForTimeout(150);
  await expect(e).toHaveAttribute('data-trial', trial0!);
  // Swipe the way the E points: only correct directions pass the 6/9 line, so passing proves the mapping.
  for (let i = 0; i < 5; i++) {
    if (!(await e.isVisible().catch(() => false))) break; // the line ends once 4 of 5 are right
    const dir = (await e.getAttribute('data-dir'))!;
    const v = { right: [70, 5], left: [-70, 5], up: [4, -70], down: [4, 70] }[dir]!;
    await drag(v[0], v[1]);
    await page.waitForTimeout(60);
  }
  await page.waitForURL(/#\/check\/p1-cover-left$/);
});

// ---- Camera distance guide (preview). No real camera: Chromium's fake stream + window.__acuityFakeFace. ----
async function toDistance(page: Page) {
  await page.goto('/?fast=1&seed=7');
  await page.getByTestId('start').click();
  await page.getByTestId('name').fill('Amma');
  await page.getByTestId('age').fill('54');
  await page.getByTestId('who-next').click();
  await page.getByTestId('card-done').click();
  await expect(page.getByTestId('dist-title')).toHaveText('Stand 3 metres away');
}
async function camPrep(page: Page) {
  await prep(page);
  await page.context().grantPermissions(['camera']);
  await page.addInitScript(() => {
    const w = window as unknown as { __tracks: MediaStreamTrack[] };
    w.__tracks = [];
    const md = navigator.mediaDevices;
    const orig = md.getUserMedia.bind(md);
    md.getUserMedia = async (c) => {
      const s = await orig(c);
      w.__tracks.push(...s.getTracks());
      return s;
    };
  });
}
const setFace = (page: Page, ipdPx: number | null) => page.evaluate((v) => (window.__acuityFakeFace = v === null ? {} : { ipdPx: v }), ipdPx);
/** Eye gap in video pixels that reads as `m` metres with the default 65 degree field of view. */
const ipdAt = (page: Page, m: number) =>
  page.evaluate((metres) => {
    const v = document.querySelector('video')!;
    const long = Math.max(v.videoWidth, v.videoHeight);
    const focal = long / 2 / Math.tan((65 * Math.PI) / 360);
    return (63 * focal) / (metres * 1000);
  }, m);

test('camera guide: Face the phone, Come closer, Step back, Stop, and the camera is released', async ({ page }) => {
  test.skip(test.info().project.name === 'iphone', 'headless WebKit has no fake camera or mic');
  await camPrep(page);
  await toDistance(page);
  await expect(page.getByTestId('cam-open')).toHaveText('Check my distance with the camera (preview)');
  await page.evaluate(() => (window.__acuityFakeFace = {}));
  await page.getByTestId('cam-open').click();
  await expect(page.getByTestId('cam-note')).toContainText('Preview: estimate only. Use a tape or floor tiles for the test.');
  await expect(page.getByTestId('cam-big')).toHaveText('Face the phone');
  await page.waitForFunction(() => document.querySelector('video')!.videoWidth > 0);
  await setFace(page, await ipdAt(page, 5));
  await expect(page.getByTestId('cam-big')).toHaveText('Come closer');
  await setFace(page, await ipdAt(page, 1.5));
  await expect(page.getByTestId('cam-big')).toHaveText('Step back');
  await setFace(page, await ipdAt(page, 3));
  await expect(page.getByTestId('cam-big')).toHaveText("Stop, you're at about 3.0 m");
  await expect(page.getByTestId('cam-est')).toHaveText('About 3.0 m');
  await page.getByTestId('cam-done').click();
  await expect(page.getByTestId('cam-panel')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __tracks: MediaStreamTrack[] }).__tracks.map((t) => t.readyState))).toEqual(['ended']);
  // It never blocked or changed the test: the normal button still carries on.
  await page.getByTestId('dist-ready').click();
  await expect(page.getByTestId('eye-start')).toBeVisible();
});

test('camera guide: one-tap calibration is saved for later checks', async ({ page }) => {
  await camPrep(page);
  await toDistance(page);
  await page.evaluate(() => (window.__acuityFakeFace = { ipdPx: 30 }));
  await page.getByTestId('cam-open').click();
  // 30 px reads as nearer than 3 m with the default focal length; calibrating says "this is 3 m".
  await expect(page.getByTestId('cam-big')).toHaveText('Step back');
  await page.getByTestId('cam-calibrate').click();
  await expect(page.getByTestId('cam-note')).toContainText('Saved on this phone');
  await expect(page.getByTestId('cam-big')).toHaveText("Stop, you're at about 3.0 m");
  const long = await page.evaluate(() => Math.max(document.querySelector('video')!.videoWidth, document.querySelector('video')!.videoHeight));
  const saved = await page.evaluate(() => Object.entries(localStorage).find(([k]) => k.endsWith('camFocalRel'))?.[1]);
  expect(Number(saved)).toBeCloseTo((30 * 3000) / 63 / long, 3);
  await page.getByTestId('cam-done').click();
});

test('camera guide: camera denied gives a calm message and the normal flow carries on', async ({ page }) => {
  await prep(page);
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError'));
  });
  await toDistance(page);
  await page.getByTestId('cam-open').click();
  await expect(page.getByTestId('cam-big')).toContainText('The camera is not available');
  await page.getByTestId('dist-ready').click();
  await expect(page.getByTestId('eye-start')).toBeVisible();
});

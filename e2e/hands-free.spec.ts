import { test, expect, type Page } from './test';
import { silence } from './silence';
import { fakeRecognition } from './fake-rec';

// Nobody should walk back to the phone between eyes: the second eye and the pinhole start by voice or by a countdown.

async function prep(page: Page, o: { countdown?: boolean; voice?: boolean } = {}) {
  await silence(page, { countdown: o.countdown });
  await fakeRecognition(page);
  await page.route('**/api/config', (r) => r.fulfill({ json: { stt: false } }));
  await page.addInitScript((voice) => {
    (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance = undefined;
    localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'en', voice }));
  }, o.voice ?? true);
}

async function setup(page: Page, query = '?fast=1&seed=7') {
  await page.goto(`/${query}`);
  await page.getByTestId('start').click();
  await page.getByTestId('name').fill('Amma');
  await page.getByTestId('age').fill('54');
  await page.getByTestId('who-next').click();
  await page.getByTestId('card-done').click();
  await page.getByTestId('dist-ready').click();
}

async function answerEye(page: Page, seeTo = '6/6') {
  const ORDER = ['6/60', '6/36', '6/24', '6/18', '6/12', '6/9', '6/6'];
  const e = page.getByTestId('optotype');
  await expect(e).toBeVisible();
  for (let i = 0; i < 80; i++) {
    if (!(await e.isVisible().catch(() => false))) {
      await page.waitForTimeout(60);
      if (!(await e.isVisible().catch(() => false))) return;
    }
    const line = (await e.getAttribute('data-line'))!;
    const dir = ORDER.indexOf(line) <= ORDER.indexOf(seeTo) ? await e.getAttribute('data-dir') : 'cantsee';
    await page.locator(`.pad [data-answer="${dir}"]`).click();
  }
  throw new Error('eye test did not end');
}

async function sayAloud(page: Page, text: string) {
  await expect.poll(() => page.evaluate((t) => (window as unknown as { __fakeSay: (t: string) => boolean }).__fakeSay(t), text), { timeout: 4000 }).toBe(true);
}

test('second eye: saying "start" from the mark begins it; no setup toggles on that screen', async ({ page }) => {
  await prep(page);
  await setup(page);
  await expect(page.getByTestId('chart-seg')).toBeVisible();
  await page.getByTestId('eye-start').click();
  await answerEye(page);
  await page.waitForURL(/#\/check\/cover-left$/);
  await expect(page.getByTestId('countdown')).toBeVisible();
  await expect(page.getByTestId('count-note')).toContainText('Say “start”');
  await expect(page.getByTestId('voice-toggle')).toHaveCount(0);
  await expect(page.getByTestId('chart-seg')).toHaveCount(0);
  await sayAloud(page, 'start');
  await expect(page.getByTestId('optotype')).toBeVisible();
  await expect(page).toHaveURL(/left/);
});

test('second eye: "wait" pauses the countdown, a tap on Start still works', async ({ page }) => {
  await prep(page);
  await setup(page);
  await page.getByTestId('eye-start').click();
  await answerEye(page);
  await page.waitForURL(/#\/check\/cover-left$/);
  await sayAloud(page, 'wait');
  await expect(page.getByTestId('countdown')).toHaveAttribute('data-state', 'paused');
  const n = await page.getByTestId('count-num').textContent();
  await page.waitForTimeout(1500);
  await expect(page.getByTestId('count-num')).toHaveText(n!);
  await expect(page.getByTestId('optotype')).toHaveCount(0);
  await page.getByTestId('eye-start').click();
  await expect(page.getByTestId('optotype')).toBeVisible();
});

test('second eye with voice off: the countdown starts it by itself', async ({ page }) => {
  await prep(page, { voice: false });
  await setup(page);
  await page.getByTestId('eye-start').click();
  await answerEye(page);
  await page.waitForURL(/#\/check\/cover-left$/);
  await expect(page.getByTestId('count-note')).toContainText('starts by itself');
  await expect(page.getByTestId('optotype')).toBeVisible({ timeout: 12_000 });
});

test('first eye: after Start, a walk-back countdown runs, and "start" skips it', async ({ page }) => {
  await prep(page, { countdown: true });
  await setup(page, '?seed=7');
  await page.getByTestId('eye-start').click();
  await expect(page.getByTestId('cover-title')).toHaveText('Walk back to your mark, 3 m away.');
  await expect(page.getByTestId('eye-start')).toHaveText('Start now');
  await expect(page.getByTestId('countdown')).toBeVisible();
  await expect(page.getByTestId('optotype')).toHaveCount(0);
  await sayAloud(page, 'ready');
  await expect(page.getByTestId('optotype')).toBeVisible();
});

test('first eye: the walk-back countdown ends on its own', async ({ page }) => {
  await prep(page, { countdown: true, voice: false });
  await setup(page, '?seed=7');
  await page.getByTestId('eye-start').click();
  await expect(page.getByTestId('countdown')).toBeVisible();
  await expect(page.getByTestId('optotype')).toBeVisible({ timeout: 14_000 });
});

test('pinhole: "skip" by voice moves on to the second eye, which also starts hands-free', async ({ page }) => {
  await prep(page);
  await setup(page);
  await page.getByTestId('eye-start').click();
  await answerEye(page, '6/24');
  await page.waitForURL(/#\/check\/pinhole-right-intro$/);
  await expect(page.getByTestId('countdown')).toBeVisible();
  await expect(page.getByTestId('count-note')).toContainText('skip');
  await sayAloud(page, 'skip');
  await page.waitForURL(/#\/check\/cover-left$/);
  await expect(page.getByTestId('countdown')).toBeVisible();
});

test('pinhole: "start" by voice begins the pinhole test', async ({ page }) => {
  await prep(page);
  await setup(page);
  await page.getByTestId('eye-start').click();
  await answerEye(page, '6/24');
  await page.waitForURL(/#\/check\/pinhole-right-intro$/);
  await sayAloud(page, 'start');
  await expect(page.getByTestId('optotype')).toBeVisible();
});

test('second eye: no repeated intro, so the mic is open when the first E shows; the first eye still waits for it', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'test WebKit has no speech voices, so the slow intro cannot be faked');
  await silence(page);
  await fakeRecognition(page);
  await page.route('**/api/config', (r) => r.fulfill({ json: { stt: false } }));
  await page.addInitScript(() => {
    localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'en', voice: true, chart: 'e' }));
    // The "which way do the arms point" intro takes 4 s to say; everything else ends at once.
    // CI Linux has no speech voices, and with none the app stays silent: give it one fake English voice.
    const fake = { name: 'Test voice', lang: 'en-IN', localService: true, default: true, voiceURI: 'test' };
    window.speechSynthesis.getVoices = () => [fake as SpeechSynthesisVoice];
    (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance = class {
      voice: unknown = null; lang = ''; rate = 1; onend: unknown = null; onerror: unknown = null;
      constructor(public text: string) {}
    };
    window.speechSynthesis.speak = (u: SpeechSynthesisUtterance) => {
      setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), /arms of the E/.test(u.text) ? 4000 : 10);
    };
  });
  await setup(page);
  const starts = () => page.evaluate(() => (window as unknown as { __recStarts: number }).__recStarts);
  await page.getByTestId('eye-start').click();
  await expect(page.getByTestId('optotype')).toBeVisible();
  const before = await starts();
  await page.waitForTimeout(1500);
  expect(await starts(), 'first eye: no listening while the intro plays').toBe(before);
  await answerEye(page);
  await page.waitForURL(/#\/check\/cover-left$/);
  await expect(page.getByTestId('countdown')).toBeVisible();
  await expect.poll(starts).toBeGreaterThan(before); // the countdown's own listener is running
  const atMark = await starts(); // read before "start": the second eye's listener may open within the same tick
  await sayAloud(page, 'start');
  await expect(page.getByTestId('optotype')).toBeVisible();
  await expect.poll(starts, { timeout: 1500 }).toBeGreaterThan(atMark);
});

// A fast reader answers a safety question before it has been read out; the app's own voice heard back is not an answer.
test('safety questions: answer while the question is still being read; its own words heard back are ignored', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'test WebKit has no speech voices, so a slow question cannot be faked');
  test.skip(info.project.name === 'phone', 'iPhone user agent: browser voice is off while the mic is open (it mutes the mic, WebKit 218815)');
  test.setTimeout(90_000);
  await silence(page);
  await fakeRecognition(page);
  await page.route('**/api/config', (r) => r.fulfill({ json: { stt: false } }));
  await page.addInitScript(() => {
    localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'en', voice: true, chart: 'e' }));
    // CI Linux has no speech voices, and with none the app stays silent: give it one fake English voice.
    const fake = { name: 'Test voice', lang: 'en-IN', localService: true, default: true, voiceURI: 'test' };
    window.speechSynthesis.getVoices = () => [fake as SpeechSynthesisVoice];
    (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance = class {
      voice: unknown = null; lang = ''; rate = 1; onend: unknown = null; onerror: unknown = null;
      constructor(public text: string) {}
    };
    window.speechSynthesis.speak = (u: SpeechSynthesisUtterance) => {
      setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), /last few days|curtain/i.test(u.text) ? 6000 : 10);
    };
  });
  await setup(page);
  await page.getByTestId('eye-start').click();
  await answerEye(page);
  await page.waitForURL(/#\/check\/cover-left$/);
  await sayAloud(page, 'start');
  await answerEye(page);
  await page.getByTestId('near-skip').click();
  await page.waitForURL(/flags-sudden$/);
  // The question echoed back: dropped silently, no "didn't catch that".
  await sayAloud(page, 'in the last few days has sight');
  await page.waitForTimeout(300);
  await expect(page).toHaveURL(/flags-sudden$/);
  await expect(page.getByTestId('voice-status')).not.toHaveAttribute('data-state', 'unclear');
  const t0 = Date.now();
  await sayAloud(page, 'no');
  await page.waitForURL(/flags-curtain$/, { timeout: 2500 });
  expect(Date.now() - t0, 'answered long before the 6 s question ended').toBeLessThan(2500);
  await sayAloud(page, 'yes');
  await page.waitForURL(/result|urgent|flags-pain$/, { timeout: 2500 });
});

test('test screen: "didn\'t catch that" never pushes the letter frame into the keypad (iPhone size, letters chart)', async ({ page }, info) => {
  test.skip(info.project.name !== 'laptop', 'sets its own viewport');
  await page.setViewportSize({ width: 440, height: 720 }); // short enough that the frame is fitted to the stage height, as on a real phone with a 6/60 letter
  await silence(page);
  await fakeRecognition(page);
  await page.route('**/api/config', (r) => r.fulfill({ json: { stt: false } }));
  await page.addInitScript(() => localStorage.setItem('eyecheck.settings', JSON.stringify({ lang: 'en', voice: true, chart: 'letters' })));
  await setup(page);
  await page.getByTestId('eye-start').click();
  await expect(page.getByTestId('optotype')).toBeVisible();
  for (let i = 0; i < 2; i++) await sayAloud(page, 'banana');
  await expect(page.getByTestId('voice-status')).toHaveAttribute('data-state', 'unclear');
  const box = (await page.getByTestId('optotype').boundingBox())!;
  const pad = (await page.locator('.pad').boundingBox())!;
  const band = (await page.locator('.test-band').boundingBox())!;
  expect(box.y + box.height, 'frame bottom above the keypad').toBeLessThanOrEqual(pad.y + 0.5);
  expect(box.y, 'frame top below the voice band').toBeGreaterThanOrEqual(band.y + band.height - 0.5);
});

test('"didn\'t catch that" is shown, not spoken: the mic stays open and the next answer counts at once', async ({ page }) => {
  await prep(page);
  await page.addInitScript(() => {
    const w = window as unknown as { __played: string[] };
    w.__played = [];
    const orig = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      w.__played.push(this.src);
      return orig.call(this);
    };
  });
  await setup(page);
  await page.getByTestId('eye-start').click();
  const e = page.getByTestId('optotype');
  await expect(e).toBeVisible();
  const first = await e.getAttribute('data-dir');
  await sayAloud(page, 'banana');
  await expect(page.locator('[data-state="unclear"]')).toContainText('banana');
  await sayAloud(page, first!);
  await expect(page.locator('[data-state="heard"]')).toBeVisible({ timeout: 2000 });
  const played = await page.evaluate(() => (window as unknown as { __played: string[] }).__played);
  expect(played.filter((u) => /voice\.(again|tap)/.test(u))).toEqual([]);
});

import './styles.css';
import { BRAND } from './brand';
import { t, type CopyKey } from './i18n';
import { LANGS, langInfo, type Lang } from './langs';
import { LINES, acuityAlt, letterHeightMm, CARD_WIDTH_MM, CARD_HEIGHT_MM, lineByName, nearEquivalent, NEAR_MM, NEAR_SIZES, lineIndex } from './optics';
import { Staircase, seededRng, type Answer, type Dir, type StairOptions } from './staircase';
import { framedEsvg, framedSvg, crowdingFrame } from './crowding';
import { isBorderline } from './borderline';
import { planLines } from './screenfit';
import { getSettings, setSettings, validCalibration, setCalibration, savePerson, saveRx, setRxWorn, getPeople, updatePerson, deletePerson, newId, FLAGS, type EyeScore, type EyeResult, type Person } from './store';
import { verdict, personLight, eyePasses, urgent, nearPasses, readerPower, pinholeHelps, onlyBorderline, needsDoctor } from './verdict';
import { blurPx, sceneSvg, coloursSvg } from './simulate';
import { speakStep, stopSpeaking, unlockAudio } from './speak';
import { registerServiceWorker, requestWakeLock } from './pwa';
import { beep, chime } from './beep';
import { VoiceInput, voiceSupported, loadConfig, parseDirection, serverSttOn } from './voice-input';
import { parseYesNo, parseDigit, firstClear, parseGo, echoWords, isEcho } from './replies';
import { parseAlternatives, TABLES } from './answers';
import { plateSet, scoreColour } from './colour';
import { parseDuoAlternatives, DUO_NOTE, type Duo } from './duochrome';
import { swipeDir } from './swipe';
import { h, svg, wait, Aborted } from './ui';
import { clinicScene } from './clinic-art';
import { openDistGuard } from './distguard';
import { speechTestScreen } from './speechtest';
import { prepChecklist } from './prep';
import { voiceBadge } from './voice-status';
import { buzz } from './haptics';
import { canUseMic, openMic, primeAudioContext } from './mic';
import { SCREEN_LINES, SCREEN_PER_LINE, SCREEN_PASS_NEEDED, summary, sessionCsv, localDay, refer, retest, isRetest, getSessions, saveSession, type Session, type ScreenLine, type Screened } from './screener';
import { rxPanel, rxLine } from './rx-ui';
import { rxOlderThanYear, rxIsEmpty, type Rx } from './rx';
import { rxCard } from './rx-card';
import { ContrastRun, type TrialEngine, CONTRAST_DISTANCE_MM, CONTRAST_LOGMAR, STEP_COUNT, greyFor, stepLabel, stepLogCS, contrastBand } from './contrast';
import { RULER_CM, openNearCam, readingAdd, formatAdd, type NearCam } from './nearpoint';
import { encodeResult, decodeResult, waLink, followUpDays, addDays, icsEvent } from './report';
import { clinicianSummary } from './clinician';
import { recordCheck, findByName } from './history';
import { trendBlock, trendText, simExtras, clinicBox } from './extras';
import { followUpCard, followUpDue, setFollowUp, followCounts } from './followup';
import { slipElement, mountSlip, unmountSlip } from './slip';
import { isPreviewChart, isCappedChart, validChart, SymbolStair, symbolSvg, symbolPad, symbolFromKey, capLight, type ChartType, type StairLike } from './optotypes';
import { parseLetterVoice } from './letters';
import { chartPicker } from './chartpick';
import { ladderView } from './ladder';

const root = document.getElementById('app')!;
const params = new URLSearchParams(location.search);
const FAST = params.has('fast');
const SEED = params.get('seed');
const SAMPLE = params.has('sample');
/** Judges' sample run (/?sample=1): scripted answers, no mic, nothing saved. Ends when the viewer leaves the result screen. */
let sampling = false;
const sampleLang = (LANGS.find((l) => l.code === params.get('lang'))?.code ?? 'en') as Lang;
/** Finest line the scripted Amma sees, per test step (index into the staircase lines; N8 for the reading check). */
const SAMPLE_SEES: Record<string, number> = { 'eye-right': lineIndex('6/9'), 'eye-left': lineIndex('6/18'), 'pinhole-left': lineIndex('6/9'), near: NEAR_SIZES.indexOf(8) };
const samplePause = (ms: number) => (FAST ? 40 : ms);

type FuTx = (key: string, vars?: Record<string, string | number>) => string;

interface Ctx {
  lang: Lang;
  signal: AbortSignal;
}

let flow: AbortController | null = null;

function lang(): Lang {
  return sampling ? sampleLang : getSettings().lang;
}
const tx = (key: CopyKey, vars?: Record<string, string | number>) => t(key, lang(), vars);

function setLangAttr() {
  document.documentElement.lang = lang();
  document.title = `${BRAND} · ${tx('app.name')}`;
}

/** Speak a copy line (clip → browser voice → silent) unless the flow was stopped. */
async function say(ctx: Ctx, key: CopyKey, vars?: Record<string, string | number>) {
  if (ctx.signal.aborted) throw new Aborted();
  await speakStep(key, t(key, ctx.lang, vars), ctx.lang);
  if (ctx.signal.aborted) throw new Aborted();
}

function screen(step: string, ...nodes: (Node | false | null | undefined)[]) {
  history.replaceState(null, '', `#/${step}`);
  root.replaceChildren(...nodes.filter((n): n is Node => !!n));
  root.querySelector<HTMLElement>('h1, [autofocus]')?.focus?.();
  window.scrollTo(0, 0);
}

/** Sample run: press a screen's main button for the viewer after a short look. */
function autoPress(el: HTMLElement, signal: AbortSignal) {
  if (sampling) void wait(samplePause(1800), signal).then(() => el.click(), () => {});
}

/**
 * Double-tap guard. A quick second tap on a button that has just moved the app on would press whatever sits in the same
 * spot on the next screen (for example "It matches", then "I'm at the mark" before it was read). A real tap within
 * 450 ms and 48 px of the last one, when that button is no longer on the page, is dropped. Browser tests turn it off.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
if (!(window as any).__acuityNoTapGuard) {
  let last: { t: number; x: number; y: number; el: Element | null } = { t: -1e9, x: 0, y: 0, el: null };
  document.addEventListener(
    'click',
    (e) => {
      if (!e.isTrusted || (e.detail === 0 && e.clientX === 0 && e.clientY === 0)) return; // programmatic or keyboard
      const quick = e.timeStamp - last.t < 450 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 48;
      if (quick && last.el && !last.el.isConnected) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      last = { t: e.timeStamp, x: e.clientX, y: e.clientY, el: (e.target as Element | null)?.closest('button, a') ?? null };
    },
    true,
  );
  // Typing on the new screen means the next tap is meant.
  document.addEventListener('input', () => (last.el = null), true);
}

function clicked(el: HTMLElement, signal: AbortSignal): Promise<void> {
  if (!el.classList.contains('link')) autoPress(el, signal);
  return new Promise((resolve, reject) => {
    el.addEventListener('click', () => resolve(), { once: true });
    signal.addEventListener('abort', () => reject(new Aborted()), { once: true });
  });
}

// Hands-free starts. Set to 0 in browser tests (e2e/silence.ts) and with ?fast, so a tap goes straight on.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const NO_COUNTDOWN = FAST || !!(window as any).__acuityNoCountdown;
const STEP_BACK_S = NO_COUNTDOWN ? 0 : 8; // 3 m and turning round takes an older person 6-8 s; "start" skips it
const AT_MARK_S = 8;
const PINHOLE_S = 20;
const MARK_AGAIN_S = 12; // prop the phone up again, then walk 3 m

/**
 * Starts the next step for someone standing at the mark, so nobody walks back to the phone: a big countdown starts it
 * by itself, "start" (or yes) by voice starts now, "wait" (or a tap on the number) pauses, "skip" skips when `skip`
 * is given, and a tap on Start always works. The countdown and listening begin once `spoken` has finished.
 */
async function handsFree(
  ctx: Ctx,
  o: { seconds: number; slot: HTMLElement; start: HTMLElement; skip?: HTMLElement; hint: CopyKey; spoken: Promise<unknown>; countNow?: boolean },
): Promise<'go' | 'skip'> {
  // The pictures chart is for small children with a helper at the phone: no listening there.
  const listen = voiceOn() && activeChart() !== 'pictures';
  const idle = () => tx(listen ? o.hint : 'go.novoice');
  const num = h('b', { class: 'count-num', 'data-testid': 'count-num' }, String(o.seconds));
  const note = h('span', { class: 'count-note', 'data-testid': 'count-note' }, idle());
  const box = h('button', { type: 'button', class: 'countdown', 'data-testid': 'countdown', 'data-state': 'waiting' }, h('small', {}, tx('go.label')), num, note);
  o.slot.replaceChildren(box);
  let left = o.seconds;
  let paused = false;
  let timer = 0;
  let finish: (v: 'go' | 'skip') => void = () => {};
  const result = new Promise<'go' | 'skip'>((resolve, reject) => {
    finish = resolve;
    ctx.signal.addEventListener('abort', () => reject(new Aborted()), { once: true });
  });
  const pause = () => {
    paused = true;
    box.dataset.state = 'paused';
    note.textContent = tx('go.paused');
  };
  const resume = () => {
    paused = false;
    box.dataset.state = 'running';
    note.textContent = idle();
  };
  box.addEventListener('click', () => (paused ? resume() : pause()));
  const voice = listen
    ? new VoiceInput(ctx.lang, (alts, l) => firstClear(alts, l, parseGo), {
        onAnswer: (v) => {
          buzz('accept');
          if (v === 'wait') pause();
          else if (v === 'go' || o.skip) finish(v);
        },
        onUnclear: () => {},
      })
    : null;
  void clicked(o.start, ctx.signal).then(() => finish('go'), () => {});
  if (o.skip) void clicked(o.skip, ctx.signal).then(() => finish('skip'), () => {});
  const count = () => {
    if (!paused) box.dataset.state = 'running';
    timer = window.setInterval(() => {
      if (paused) return;
      left = Math.max(0, left - 1);
      num.textContent = String(left);
      if (left === 0) finish('go');
    }, 1000);
  };
  try {
    if (o.countNow) count();
    // Listen only once the app has stopped talking (it would hear its own "say start"). A clip that never reports its
    // end (iPhone Safari) must not hold the countdown, so speech gets at most 6 s.
    await Promise.race([o.spoken, wait(6000, ctx.signal), result]);
    if (!o.countNow) count();
    voice?.start();
    return await result;
  } finally {
    clearInterval(timer);
    voice?.stop();
  }
}

/** "Didn't catch that": one short low tone instead of a spoken line, so listening never stops. */
const againTone = () => beep(330, 70);
/** What the recogniser heard, shown after "didn't catch that" so the person (and we) can see why. */
const heardNote = (text: string) => {
  const t = text.trim();
  return t && t.length <= 40 ? ` (“${t}”)` : '';
};

const disclaimer = () => h('p', { class: 'disclaimer', 'data-testid': 'disclaimer' }, tx('common.disclaimer'));

// ---------- Home ----------

function home() {
  flow?.abort();
  stopSpeaking();
  setLangAttr();
  const people = getPeople().slice(-6).reverse();
  const s = getSettings();
  const langSel = h(
    'select',
    {
      'aria-label': tx('home.lang'),
      'data-testid': 'lang',
      onchange: (e: Event) => {
        setSettings({ lang: (e.target as HTMLSelectElement).value as Lang });
        home();
      },
    },
    ...LANGS.map((l) => h('option', { value: l.code, selected: l.code === s.lang }, `${l.native}${l.tier === 2 ? ' (beta)' : ''}`)),
  );
  screen(
    '',
    h(
      'main',
      { class: 'home' },
      h(
        'div',
        { class: 'home-top' },
        h('header', { class: 'brand' }, eyeMark(), h('div', {}, h('p', { class: 'brand-name' }, BRAND), h('p', { class: 'brand-sub' }, tx('app.name')))),
        h('label', { class: 'lang' }, h('span', {}, tx('home.lang')), langSel),
      ),
      // Wide screens: the promise and Start on the left, the E and how it works on the right. Phones: one column.
      h(
        'div',
        { class: 'home-left' },
        heroTitle(tx('app.tagline')),
        h('p', { class: 'need' }, tx('home.steps')),
        voiceBadge(tx, voiceInputs, false),
        h('button', { class: 'primary', 'data-testid': 'start', onclick: () => ((location.hash = '#/check'), undefined) }, tx('home.start')),
        chartPicker(tx),
        h('a', { class: 'link', href: `?sample=1&lang=${s.lang}`, 'data-testid': 'sample' }, tx('home.sample')),
        h('a', { class: 'link', href: '#/screen', 'data-testid': 'screener' }, tx('home.screener')),
      ),
      h(
        'div',
        { class: 'home-right' },
        guide(),
        demoE(),
        h(
          'section',
          { class: 'home-how', 'aria-labelledby': 'how-title' },
          h('h2', { id: 'how-title' }, tx('home.howTitle')),
          h('ol', {}, ...(['home.how1', 'home.how2', 'home.how3'] as const).map((k) => h('li', {}, tx(k)))),
        ),
      ),
      people.length > 0 &&
        h(
          'section',
          { class: 'people' },
          ...people.map((p) => {
            const light = capLight(p, personLight(p, s.passLine));
            return h('a', { class: `person ${light}`, href: `#/result/${p.id}`, 'data-testid': 'person' }, h('span', { class: 'dot' }), h('span', {}, p.name));
          }),
        ),
      people.length > 0 && h('a', { class: 'link people-manage', href: '#/people', 'data-testid': 'people-manage' }, tx('ppl.manage')),
      peopleExtras(people, s.passLine),
      disclaimer(),
    ),
  );
}

/** Under the person pills: the trend since last time, and the "Did they see an eye doctor?" card once a day or more has passed. */
function peopleExtras(people: Person[], passLine: string) {
  const items = people
    .map((p) => {
      const light = personLight(p, passLine);
      const lines = trendText(p, tx as FuTx, langInfo(lang()).bcp47);
      const due = followUpDue(p, needsDoctor(p, passLine) ? light : 'green');
      if (!lines.length && !due) return null;
      return h(
        'div',
        { class: 'person-extra', 'data-testid': 'person-extra' },
        h('strong', {}, p.name),
        ...lines.map((l) => h('p', { class: 'hint', 'data-testid': 'person-trend' }, l)),
        due &&
          followUpCard(p, {
            tx: tx as FuTx,
            onSave: (fu) => setFollowUp(p.id, fu),
            onRemind: () => remindDownload(p, addDays(p.at ? new Date(p.at) : new Date(), followUpDays(light, urgent(p)))),
            onSlip: () => (location.hash = `#/result/${p.id}/slip`),
          }),
      );
    })
    .filter((x): x is HTMLDivElement => !!x);
  return items.length > 0 && h('section', { class: 'people-extras' }, ...items);
}

function eyeMark() {
  return svg(`<svg class="mark" viewBox="0 0 40 40" aria-hidden="true"><path d="M2 20C8 10 14 6 20 6s12 4 18 14c-6 10-12 14-18 14S8 30 2 20z" fill="none" stroke="currentColor" stroke-width="2.5"/><g transform="translate(14 14)"><path d="M0 0h12v2.4H2.4v2.4H12v2.4H2.4v2.4H12V12H0z" fill="currentColor"/></g></svg>`);
}

/** The eye doctor who "speaks" the prompts (the clips are a woman's voice): a face for the voice. */
function doctorImg(size: number) {
  return h('img', { src: '/img/doctor-256.webp', srcset: '/img/doctor-256.webp 256w, /img/doctor-512.webp 512w', sizes: `${size}px`, alt: '', width: size, height: size, decoding: 'async' });
}

/** Small round portrait beside the voice line and the verdict; gets a soft ring while the voice plays (CSS, html[data-speaking]). */
function guideAvatar() {
  return h('span', { class: 'guide-avatar', 'aria-hidden': 'true' }, doctorImg(52));
}

function guide() {
  return h(
    'figure',
    { class: 'guide', 'data-testid': 'guide' },
    svg(clinicScene()),
    h('span', { class: 'guide-pic' }, doctorImg(112)),
    h('figcaption', { class: 'guide-say' }, tx('home.guide')),
  );
}

function demoE() {
  // The E with the word a person would say for it: the whole product in one picture.
  return h('div', { class: 'demo-e', 'aria-hidden': 'true' }, optotype('left', 72), h('span', { class: 'demo-say' }, tx('ans.left')));
}

/** The tagline as one heading: the first sentence is the promise, the rest is set smaller under it. */
function heroTitle(text: string) {
  const m = /^(.+?[.!?।])\s+(.+)$/su.exec(text);
  return h('h1', { tabindex: -1, class: 'hero' }, m ? h('span', { class: 'hero-lead' }, m[1]) : text, m && ' ', m && h('span', { class: 'hero-sub' }, m[2]));
}

// ---------- Optotype ----------

const ROT: Record<Dir, number> = { right: 0, down: 90, left: 180, up: 270 };

/**
 * Tumbling E, 5×5 strokes, arms pointing `dir`. `sizePx` = full letter height in CSS px. `avail` = the biggest square
 * the stage can hold: when it is given the E gets its crowding frame (crowding.ts), else it is drawn bare.
 */
function optotype(dir: Dir, sizePx: number, avail = sizePx) {
  return svg(framedEsvg(sizePx, ROT[dir], avail).svg);
}

/** A letter or picture with the same crowding frame (the symbol's 5x5 box is clipped inside it, as when drawn bare). */
function framedSymbol(sym: string, sizePx: number, avail: number) {
  const bare = symbolSvg(sym, sizePx);
  if (!crowdingFrame(sizePx, avail).framed) return bare;
  return svg(framedSvg(`<svg width="5" height="5" viewBox="0 0 5 5">${bare.innerHTML}</svg>`, sizePx, avail, `data-symbol="${sym}"`).svg);
}

// ---------- Check flow ----------

async function runCheck(sample = false) {
  flow?.abort();
  flow = new AbortController();
  sampling = sample;
  if (sample) {
    setLangAttr();
    showSampleBanner();
  }
  const keep = (p: Person) => sampling || recordCheck(p); // the sample person is never stored
  const ctx: Ctx = { lang: lang(), signal: flow.signal };
  let release: (() => void) | null = null;
  try {
    const person = await whoScreen(ctx);
    const pxPerMm = validCalibration(window.devicePixelRatio)?.pxPerMm ?? (await cardScreen(ctx));
    const distanceMm = await distanceScreen(ctx);
    person.distanceMm = distanceMm;
    if (isPreviewChart(activeChart())) person.chart = activeChart() as 'letters' | 'pictures';
    release = await requestWakeLock();
    for (const eye of ['right', 'left'] as const) {
      person[eye] = await testEye(ctx, eye, pxPerMm, distanceMm, eye === 'left');
      keep(person);
    }
    const near = await nearScreen(ctx, pxPerMm);
    if (near) person.near = near;
    keep(person);
    person.flags = await flagsScreen(ctx);
    keep(person);
    if (!urgent(person) && !sampling && (await extrasOffer(ctx))) {
      person.colour = await colourTest(ctx);
      keep(person);
      person.amsler = { right: await amslerQ(ctx, 'right', pxPerMm), left: await amslerQ(ctx, 'left', pxPerMm) };
      person.dial = { right: await dialQ(ctx, 'right'), left: await dialQ(ctx, 'left') };
      await backToMark(ctx, distanceMm); // the red-green letters are drawn for the mark, and short sight only shows at distance
      person.duo = { right: await duoQ(ctx, 'right', pxPerMm, distanceMm), left: await duoQ(ctx, 'left', pxPerMm, distanceMm) };
      chime(); // the person is at the mark: done, come back to the phone for the result
      keep(person);
    }
    release?.();
    release = null;
    if (sampling) renderResult(person, false, 'result/sample');
    else location.hash = `#/result/${person.id}`;
  } catch (e) {
    if (!(e instanceof Aborted)) throw e;
  } finally {
    release?.();
    stopSpeaking();
  }
}

function showSampleBanner() {
  document.body.classList.add('sampling');
  document.getElementById('sample-banner')?.remove();
  document.body.append(h('p', { id: 'sample-banner', 'data-testid': 'sample-banner', role: 'status' }, tx('sample.banner')));
}

/** The words Amma "says" for a scripted answer, in the sample language (first entry of the voice tables). */
function sampleWord(a: Answer): string {
  const t = TABLES[lang()];
  return a === 'cantsee' ? (t?.cantsee[0] ?? "can't see") : (t?.dirs[a][0] ?? a);
}
const sampleSays = (word: string) => tx('sample.says', { name: 'Amma', word });

function whoScreen(ctx: Ctx): Promise<Person> {
  const n = getPeople().length + 1;
  const name = h('input', { id: 'name', value: `${tx('who.name')} ${n}`, autocomplete: 'off', 'data-testid': 'name', enterkeyhint: 'next' });
  const age = h('input', { id: 'age', type: 'number', inputmode: 'numeric', min: '1', max: '110', placeholder: '—', 'data-testid': 'age' });
  const young = h('p', { class: 'warn', hidden: true }, tx('who.young'));
  const next = h('button', { class: 'primary', 'data-testid': 'who-next' }, tx('common.next'));
  age.addEventListener('input', () => (young.hidden = !(Number(age.value) > 0 && Number(age.value) < 5)));
  // Glasses prescription (preview): kept on the phone, attached to this person when they press Next.
  let rx: Rx | undefined;
  const rxBox = h('div', { class: 'rx-box' });
  const showRx = () => {
    const addBtn = h('button', { class: 'secondary', type: 'button', 'data-testid': 'rx-add', onclick: openRx }, tx('rx.add'));
    rxBox.replaceChildren(
      ...(rx && !rxIsEmpty(rx)
        ? [h('p', { class: 'hint', 'data-testid': 'rx-line' }, rxLine(rx), ' ', h('button', { class: 'link', type: 'button', 'data-testid': 'rx-edit', onclick: openRx }, tx('rx.edit')))]
        : [addBtn]),
    );
  };
  const openRx = () =>
    rxBox.replaceChildren(
      rxPanel({
        initial: rx,
        onSave: (r) => ((rx = r), showRx()),
        onCancel: showRx,
      }),
    );
  showRx();
  screen(
    'check/who',
    h(
      'main',
      { class: 'form' },
      back(),
      h('h1', { tabindex: -1 }, tx('who.title')),
      h('label', { for: 'name' }, tx('who.name')),
      name,
      h('label', { for: 'age' }, tx('who.age')),
      age,
      young,
      h('p', { class: 'hint' }, tx('who.glasses')),
      rxBox,
      next,
    ),
  );
  name.select();
  if (sampling) (name.value = 'Amma'), (age.value = '54');
  return clicked(next, ctx.signal).then(() => ({
    id: (sampling ? undefined : findByName(name.value)?.id) ?? newId(), // same name = same person: the new check joins their history
    name: name.value.trim() || `${tx('who.name')} ${n}`,
    age: ageOf(age.value),
    at: new Date().toISOString(),
    distanceMm: getSettings().distanceMm,
    ...(rx && !rxIsEmpty(rx) ? { rx } : {}),
  }));
}

function back() {
  return h('a', { class: 'back', href: '#/', 'data-testid': 'back' }, `‹ ${tx('common.back')}`);
}

async function cardScreen(ctx: Ctx): Promise<number> {
  const coarse = matchMedia('(pointer: coarse)').matches;
  // A card (85.6 mm) is wider than most phone screens (about 65-77 mm), so on a narrow screen it stands upright:
  // 54 mm across. The box must never be squeezed by the screen edge, or no card can match it.
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const upright = vw < CARD_WIDTH_MM * 8;
  const across = upright ? CARD_HEIGHT_MM : CARD_WIDTH_MM;
  const maxPx = Math.max(3, Math.min(12, Math.floor(((vw - 16) / across) * 100) / 100));
  let pxPerMm = Math.min(coarse ? 6.3 : 4.5, maxPx);
  const box = h('div', { class: 'card-box', 'data-testid': 'card-box', 'data-upright': upright ? 'yes' : 'no' }, h('span', {}, upright ? 'ID-1 · 54 × 85.6 mm' : 'ID-1 · 85.6 × 54 mm'));
  const slider = h('input', { type: 'range', min: '2', max: String(maxPx), step: '0.01', value: String(pxPerMm), 'aria-label': tx('card.title'), 'data-testid': 'card-slider' });
  const apply = () => {
    box.style.width = `${(upright ? CARD_HEIGHT_MM : CARD_WIDTH_MM) * pxPerMm}px`;
    box.style.height = `${(upright ? CARD_WIDTH_MM : CARD_HEIGHT_MM) * pxPerMm}px`;
    slider.value = String(pxPerMm);
  };
  slider.addEventListener('input', () => ((pxPerMm = Number(slider.value)), apply()));
  const nudge = (d: number) => () => ((pxPerMm = Math.max(2, Math.min(maxPx, pxPerMm + d))), apply());
  const done = h('button', { class: 'primary', 'data-testid': 'card-done' }, tx('card.done'));
  screen(
    'check/card',
    h(
      'main',
      { class: 'form card' },
      back(),
      h('h1', { tabindex: -1 }, tx('card.title')),
      h('p', {}, tx('card.body')),
      box,
      h('div', { class: 'nudge' }, h('button', { onclick: nudge(-0.02), 'aria-label': tx('card.smaller') }, '−'), slider, h('button', { onclick: nudge(0.02), 'aria-label': tx('card.bigger') }, '+')),
      done,
    ),
  );
  apply();
  await clicked(done, ctx.signal);
  if (!sampling) setCalibration({ pxPerMm, dpr: window.devicePixelRatio, at: new Date().toISOString() });
  return pxPerMm;
}

async function distanceScreen(ctx: Ctx): Promise<number> {
  return new Promise((resolve, reject) => {
    let stopGuard: (() => void) | null = null;
    const endGuard = () => (stopGuard?.(), (stopGuard = null));
    const render = () => {
      endGuard();
      const d = getSettings().distanceMm;
      const three = d === 3000;
      const ready = h('button', { class: 'primary', 'data-testid': 'dist-ready', onclick: () => (endGuard(), resolve(d)) }, tx('dist.ready'));
      const camHost = h('div', { 'data-testid': 'cam-host' });
      const camBtn = h(
        'button',
        {
          class: 'link',
          'data-testid': 'cam-open',
          onclick: () => {
            endGuard();
            camBtn.hidden = true;
            stopGuard = openDistGuard(camHost, d, tx, () => ((camBtn.hidden = false), (stopGuard = null)));
          },
        },
        tx('cam.btn'),
      );
      autoPress(ready, ctx.signal);
      screen(
        'check/distance',
        h(
          'main',
          { class: 'form' },
          back(),
          h('h1', { tabindex: -1, 'data-testid': 'dist-title' }, tx(three ? 'dist.title' : 'dist.title2')),
          distanceArt(three),
          h('ul', { class: 'how' }, ...(three ? [h('li', {}, tx('dist.tape')), h('li', {}, tx('dist.tiles')), h('li', {}, tx('dist.arms'))] : [h('li', {}, tx('dist.tape2'))])),
          h('p', { class: 'hint' }, tx('dist.prop')),
          prepChecklist(tx),
          ready,
          camBtn,
          camHost,
          h(
            'button',
            { class: 'link', 'data-testid': 'dist-toggle', onclick: () => (setSettings({ distanceMm: three ? 2000 : 3000 }), render()) },
            tx(three ? 'dist.small' : 'dist.use3'),
          ),
        ),
      );
    };
    ctx.signal.addEventListener('abort', () => (endGuard(), reject(new Aborted())), { once: true });
    render();
  });
}

function distanceArt(three: boolean) {
  const tiles = three ? 5 : 3;
  const w = 300;
  const tileW = (w - 70) / 5;
  let cells = '';
  for (let i = 0; i < tiles; i++) cells += `<rect x="${40 + i * tileW}" y="70" width="${tileW - 2}" height="14" rx="1" class="tile"/>`;
  const end = 40 + tiles * tileW;
  return svg(
    `<svg class="dist-art" viewBox="0 0 ${w} 96" role="img" aria-label="${three ? '3' : '2'} m"><rect x="14" y="30" width="16" height="28" rx="3" class="phone"/>${cells}<circle cx="${end + 8}" cy="30" r="7" class="person"/><path d="M${end + 8} 38v26" class="person-line"/><text x="${(40 + end) / 2}" y="60" text-anchor="middle" class="dist-label">${three ? '3 m' : '2 m'}</text></svg>`,
  );
}

/**
 * Cover-one-eye screen. `atMark`: the person is already standing at the mark (the second eye, after a pinhole), so the
 * next eye starts hands-free (countdown or "start"). Otherwise a tap on Start gives a short walk-back countdown.
 */
async function coverScreen(ctx: Ctx, eye: 'right' | 'left', tag = '', o: { atMark?: boolean; distanceMm?: number } = {}) {
  const key: CopyKey = eye === 'right' ? 'eye.coverLeft' : 'eye.coverRight';
  const start = h('button', { class: 'primary', 'data-testid': 'eye-start' }, tx('eye.start'));
  const howKey = (): CopyKey => (activeChart() === 'letters' ? 'opt.hintLetters' : 'eye.how');
  const how = h('p', { 'data-testid': 'eye-how' }, tx(howKey()));
  const title = h('h1', { tabindex: -1, 'data-testid': 'cover-title' }, tx(key));
  const slot = h('div', { class: 'go-slot', 'data-testid': 'go-slot' });
  // Family check: pick the chart right here, before the first eye. Letters look like the clinic chart; the E needs no
  // reading. The pick is saved, so the second eye and later checks use it. Pictures (small children) stay on Home.
  let chartSeg: HTMLElement | null = null;
  if (!tag && !o.atMark && !sampling && activeChart() !== 'pictures') {
    const opt = (c: 'letters' | 'e', label: CopyKey, sub: CopyKey) =>
      h('button', { type: 'button', class: 'seg-opt', 'data-chart': c, 'data-testid': `chart-${c}`, 'aria-pressed': String(activeChart() === c), onclick: () => pickChart(c) }, h('b', {}, c === 'letters' ? 'H K Z' : 'E'), h('span', {}, tx(label)), h('small', {}, tx(sub)));
    const opts = [opt('letters', 'opt.seg.letters', 'opt.seg.lettersSub'), opt('e', 'opt.seg.e', 'opt.seg.eSub')];
    const pickChart = (c: 'letters' | 'e') => {
      setSettings({ chart: c });
      for (const b of opts) b.setAttribute('aria-pressed', String(b.dataset.chart === c));
      how.textContent = tx(howKey());
    };
    chartSeg = h('div', { class: 'chart-seg', role: 'group', 'aria-label': tx('opt.chart'), 'data-testid': 'chart-seg' }, ...opts);
  }
  screen(
    `check/${tag}cover-${eye}`,
    h(
      'main',
      { class: 'form cover' },
      h('p', { class: 'eyebrow' }, tx(eye === 'right' ? 'eye.right' : 'eye.left')),
      coverArt(eye),
      title,
      chartSeg ?? null,
      how,
      h('p', { class: 'hint' }, tx('eye.helper')),
      !o.atMark && voiceToggle(),
      !o.atMark && vadToggle(),
      slot,
      start,
    ),
  );
  const spoken = say(ctx, key).catch(() => {});
  if (o.atMark) {
    await handsFree(ctx, { seconds: AT_MARK_S, slot, start, hint: 'go.voice', spoken: voiceOn() && activeChart() !== 'pictures' ? spoken.then(() => say(ctx, 'go.voice')).catch(() => {}) : spoken });
  } else {
    await clicked(start, ctx.signal);
    unlockAudio();
    if (!tag && STEP_BACK_S > 0 && o.distanceMm) {
      // Whoever tapped Start walks back to the mark before the first letter shows.
      stopSpeaking();
      const vars = { d: String(Math.round(o.distanceMm / 100) / 10) };
      title.textContent = tx('go.stepBack', vars);
      start.textContent = tx('go.now');
      chartSeg?.remove();
      await handsFree(ctx, { seconds: STEP_BACK_S, slot, start, hint: 'go.voice', spoken: say(ctx, 'go.stepBack', vars).catch(() => {}), countNow: true });
    }
  }
  stopSpeaking();
  unlockAudio();
}

/** Inputs for the voice-status badge (see voice-status.ts). */
const voiceInputs = () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as any;
  return {
    sample: sampling,
    voiceSetting: getSettings().voice,
    supported: voiceSupported(),
    serverStt: serverSttOn(),
    canMic: canUseMic(),
    browserRec: !!(w.SpeechRecognition ?? w.webkitSpeechRecognition),
  };
};

const voiceOn = () => !sampling && getSettings().voice && voiceSupported();
// iPhone only lets a page start audio and the mic inside a real tap, and a promise continuation after `await clicked()`
// may already be outside it. So every tap wakes the audio engine here, synchronously, and the taps that start a voice
// test also open the mic (one prompt, one stream for the session).
const MIC_TAPS = '[data-testid="eye-start"],[data-testid="scr-test"],[data-testid="voice-toggle"],[data-testid="near-start"],[data-testid="pin-start"]';
document.addEventListener(
  'click',
  (e) => {
    primeAudioContext();
    if (voiceOn() && canUseMic() && (e.target as Element | null)?.closest?.(MIC_TAPS)) void openMic();
  },
  { capture: true },
);
/** Chart in use: the stored setting, but the sample run and anything unknown always use the tumbling E. */
const activeChart = (): ChartType => {
  const c = getSettings().chart;
  return sampling || !validChart(c) ? 'e' : c;
};

function voiceToggle() {
  if (sampling || !voiceSupported()) return null;
  const box = h('input', { type: 'checkbox', checked: getSettings().voice, 'data-testid': 'voice-toggle' });
  box.addEventListener('change', () => setSettings({ voice: box.checked }));
  return h('label', { class: 'toggle' }, box, h('span', {}, h('strong', {}, tx('voice.label')), h('small', {}, tx('voice.privacy'))));
}

/** Experimental, collapsed, and only when server speech is on (it changes nothing for browser speech). */
function vadToggle() {
  if (sampling || !voiceSupported() || !serverSttOn()) return null;
  const box = h('input', { type: 'checkbox', checked: getSettings().vad === true, 'data-testid': 'vad-toggle' });
  box.addEventListener('change', () => setSettings({ vad: box.checked }));
  return h(
    'details',
    { class: 'experimental', 'data-testid': 'vad-details' },
    h('summary', {}, tx('vad.experimental')),
    h('label', { class: 'toggle' }, box, h('span', {}, h('strong', {}, tx('vad.label')), h('small', {}, tx('vad.hint')))),
  );
}

function coverArt(eye: 'right' | 'left') {
  // Face seen from the front: the person's left eye is on the viewer's right.
  const coveredX = eye === 'right' ? 62 : 38;
  const openX = eye === 'right' ? 38 : 62;
  return svg(
    `<svg class="cover-art" viewBox="0 0 100 80" aria-hidden="true"><ellipse cx="50" cy="42" rx="30" ry="36" class="face"/><ellipse cx="${openX}" cy="36" rx="7" ry="4.5" class="eye-open"/><circle cx="${openX}" cy="36" r="2.6" class="pupil"/><rect x="${coveredX - 12}" y="24" width="24" height="26" rx="10" class="palm"/></svg>`,
  );
}

const ANSWERS: { a: Answer; key: CopyKey; arrow: string }[] = [
  { a: 'up', key: 'ans.up', arrow: '↑' },
  { a: 'left', key: 'ans.left', arrow: '←' },
  { a: 'right', key: 'ans.right', arrow: '→' },
  { a: 'down', key: 'ans.down', arrow: '↓' },
];

type Pick = Answer | 'undo' | { fix: Answer };

/** One eye at distance, full staircase on the Snellen lines. */
async function acuityTest(ctx: Ctx, eye: 'right' | 'left', pxPerMm: number, distanceMm: number, pinhole: boolean, heardHow = false): Promise<EyeScore> {
  // Lines this screen cannot draw truthfully are not tested; sizes snap to whole device pixels (screenfit.ts).
  const fit = planLines(pxPerMm, window.devicePixelRatio || 1, distanceMm);
  const r = await optoTest(ctx, {
    step: `${pinhole ? 'pinhole' : 'eye'}-${eye}`,
    label: tx(eye === 'right' ? 'eye.right' : 'eye.left') + (pinhole ? ' · ⦿' : ''),
    seedOff: (eye === 'left' ? 1 : 0) + (pinhole ? 2 : 0),
    // The second eye skips the 8 s "which way do the arms point" intro: it was heard on the first eye, and without it the
    // first E arrives with the mic already open.
    intro: pinhole || heardHow || activeChart() !== 'e' ? null : 'eye.how',
    chart: activeChart(),
    sizePx: (i) => fit.lines[i].heightCss,
    name: (i) => LINES[i].name,
    stair: { maxIdx: fit.maxIdx },
    borderlineAt: pinhole || activeChart() !== 'e' ? undefined : getSettings().passLine,
  });
  const line = r.idx === null ? null : LINES[r.idx];
  return { line: line?.name ?? null, logmar: line ? line.logmar : 1.3, trials: r.trials, ...(r.borderline && { borderline: true }), ...(r.limited && { limited: true }) };
}

/** One eye, start to finish: cover prompt, chart, pinhole when the eye falls short. Used by the check and by "check this eye again". */
async function testEye(ctx: Ctx, eye: 'right' | 'left', pxPerMm: number, distanceMm: number, atMark = false): Promise<EyeResult> {
  await coverScreen(ctx, eye, '', { atMark, distanceMm });
  const score = await acuityTest(ctx, eye, pxPerMm, distanceMm, false, atMark);
  if (eyePasses(score, getSettings().passLine)) return score;
  const pin = await pinholeScreen(ctx, eye, pxPerMm, distanceMm);
  return pin ? { ...score, pinhole: pin } : score;
}

/** "Check this eye again": re-run one eye of a saved person and replace that eye's result. */
async function runRetest(id: string, eye: 'right' | 'left') {
  const p = getPeople().find((x) => x.id === id);
  if (!p) return home();
  flow?.abort();
  flow = new AbortController();
  sampling = false;
  const ctx: Ctx = { lang: lang(), signal: flow.signal };
  let release: (() => void) | null = null;
  try {
    const pxPerMm = validCalibration(window.devicePixelRatio)?.pxPerMm ?? (await cardScreen(ctx));
    release = await requestWakeLock();
    p[eye] = await testEye(ctx, eye, pxPerMm, p.distanceMm);
    recordCheck(p); // same check (same `at`): replaces its history entry, keeps the "did you go" answer
    release?.();
    release = null;
    location.hash = `#/result/${p.id}`;
  } catch (e) {
    if (!(e instanceof Aborted)) throw e;
  } finally {
    release?.();
  }
}

interface OptoSpec {
  step: string;
  label: string;
  seedOff: number;
  intro: CopyKey | null;
  /** E height in CSS px for staircase line index i (0 = largest). */
  sizePx: (i: number) => number;
  name: (i: number) => string;
  /** Screener: one fixed line, stricter pass rule. */
  stair?: StairOptions;
  /** Screener: a swipe on the E answers like tapping that arrow. */
  swipe?: boolean;
  /** Faint letters: a different step sequence with the Staircase interface, a per-step paint, and no line name on screen. */
  engine?: TrialEngine;
  paint?: (e: SVGSVGElement, idx: number) => void;
  quiet?: boolean;
  /** Chart type (default the tumbling E). Letters and pictures are previews (optotypes.ts). */
  chart?: ChartType;
  /** Pass line to judge "borderline" against (borderline.ts). Omit for tests that have none (pinhole, reading, faint letters, preview charts). */
  borderlineAt?: string;
}

/** Tumbling-E staircase. Answers come from voice, the tap pad or the keyboard; all three always work. */
async function optoTest(ctx: Ctx, o: OptoSpec): Promise<{ idx: number | null; trials: number; borderline: boolean; limited: boolean }> {
  const chart = o.chart ?? 'e';
  const st: StairLike = (o.engine as unknown as StairLike | undefined) ?? (isPreviewChart(chart)
    ? new SymbolStair(chart, { ...o.stair, seed: SEED ? Number(SEED) + o.seedOff : undefined })
    : new Staircase({ ...o.stair, rng: SEED ? seededRng(Number(SEED) + o.seedOff) : Math.random }));
  const stage = h('div', { class: 'stage', 'data-testid': 'stage' });
  const progress = h('p', { class: 'progress', 'data-testid': 'progress' });
  const status = h('p', { class: 'voice-status', 'data-testid': 'voice-status', 'aria-live': 'polite' });
  const caption = h('p', { class: 'caption', 'data-testid': 'caption' });
  let pick: ((a: Pick) => void) | null = null;
  const choose = (a: Pick) => () => pick?.(a);
  const ePad = h(
    'div',
    { class: 'pad', 'data-testid': 'pad' },
    ...ANSWERS.map((x) => h('button', { class: `arrow ${x.a}`, 'data-answer': x.a, 'aria-label': tx(x.key), onclick: choose(x.a) }, h('span', { 'aria-hidden': 'true' }, x.arrow), h('small', {}, tx(x.key)))),
    h('button', { class: 'cantsee', 'data-answer': 'cantsee', onclick: choose('cantsee') }, tx('ans.cantsee')),
  );
  const pad = isPreviewChart(chart) ? symbolPad(chart, (a) => choose(a as Answer), (sym) => tx(`opt.pic.${sym}` as CopyKey), tx('ans.cantsee')) : ePad;
  const previewBar = isCappedChart(chart) && h('div', { class: 'preview-bar', 'data-testid': 'preview-chip' }, h('p', { class: 'preview-chip' }, tx('opt.preview')), h('p', { class: 'hint' }, tx('opt.hintPictures')));
  const undo = h('button', { class: 'link undo', 'data-testid': 'undo', onclick: choose('undo') }, svg('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7 4 12l5 5M4.5 12H15a5 5 0 0 1 0 10h-3"/></svg>'), h('span', {}, tx('eye.undo')));
  // Clinic-chart cues (ladder.ts): the chart lines with this one marked, and the answers on this line as dots.
  // Not for the faint-letters check (one size, no lines) or the screener's single pass line.
  const cues = !o.engine && !o.quiet;
  const rules = cues ? st.config() : null;
  const lv = cues ? ladderView(Array.from({ length: rules!.mode === 'fixed' ? 0 : (o.stair?.maxIdx ?? LINES.length - 1) + 1 }, (_, i) => o.name(i))) : null;
  // Heard flash: the word, large, for half a second, readable from 3 m. Neutral: never says right or wrong.
  const flash = h('p', { class: 'heard-flash', 'aria-hidden': 'true' });
  let flashTimer = 0;
  const showHeard = (text: string) => {
    flash.textContent = text;
    flash.classList.add('on');
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => flash.classList.remove('on'), 520);
  };
  const onKey = (e: KeyboardEvent) => {
    const map: Record<string, Answer | 'undo'> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', ' ': 'cantsee', x: 'cantsee', Backspace: 'undo' };
    const a = isPreviewChart(chart) ? (symbolFromKey(chart, e.key) as Answer | 'undo' | null) : map[e.key];
    if (a && pick) (e.preventDefault(), pick(a));
  };
  const word = (a: Answer) => (chart === 'letters' && a !== 'cantsee' ? String(a) : tx(a === 'cantsee' ? 'ans.cantsee' : (`ans.${a}` as CopyKey)));

  // Voice: pause while the app talks so it never hears itself; "unclear" re-asks, never scores.
  let speaking = false;
  const talk = async (key: CopyKey) => {
    speaking = true;
    voice?.pause();
    try {
      await say(ctx, key);
    } finally {
      speaking = false;
      if (!ctx.signal.aborted) voice?.resume();
    }
  };
  const voice =
    voiceOn() && chart !== 'pictures' // pictures: the adult taps; no listening for room chatter
      ? new VoiceInput(ctx.lang, (chart === 'letters' ? parseLetterVoice : parseDirection) as unknown as typeof parseDirection, {
          onAnswer: (hd) => {
            if (!pick || speaking) return;
            status.textContent = tx(hd.correction ? 'voice.fixed' : 'voice.heard', { word: word(hd.answer) });
            status.dataset.state = 'heard';
            showHeard(status.textContent);
            pick(hd.correction ? { fix: hd.answer } : hd.answer);
          },
          onUnclear: (misses, text) => {
            if (!pick || speaking) return;
            buzz('again');
            status.dataset.state = 'unclear';
            const key = misses >= 2 && chart === 'e' ? 'voice.tap' : 'voice.again';
            status.textContent = tx(key) + heardNote(text);
            againTone(); // shown, not spoken: speaking would close the mic for seconds, and the person may already be answering
          },
          onState: (s, detail) => {
            if (s === 'error' && (detail === 'not-allowed' || detail === 'service-not-allowed')) {
              status.dataset.state = 'blocked';
              status.textContent = tx('voice.blocked');
            } else if (s === 'error' && detail === 'down') {
              status.dataset.state = 'blocked';
              status.textContent = tx('voice.down');
            } else if (s === 'listening' && status.dataset.state !== 'heard' && status.dataset.state !== 'unclear') {
              status.dataset.state = 'listening';
              status.textContent = `● ${tx('voice.listening')}`;
            }
          },
        })
      : null;

  screen(
    `check/${o.step}`,
    h(
      'main',
      { class: 'test', 'data-voice': voice ? 'on' : 'off' },
      h('header', { class: 'test-top' }, h('span', { class: 'test-label' }, o.label), progress, lv?.dots, voiceBadge(tx, voiceInputs)),
      lv && lv.ladder.childElementCount > 0 && lv.ladder,
      (voice || sampling) && h('div', { class: 'test-band' }, voice && guideAvatar(), voice && status, voice && flash, sampling && caption),
      stage,
      h('footer', {}, previewBar, o.swipe && h('p', { class: 'hint', 'data-testid': 'swipe-hint' }, tx('scr.swipe')), pad, undo),
    ),
  );
  document.addEventListener('keydown', onKey);
  if (o.swipe) {
    // Pointer events cover finger, pen and mouse. The longer axis of a 40 px+ drag is the way the child points.
    stage.classList.add('swipe');
    let from: { x: number; y: number } | null = null;
    stage.addEventListener('pointerdown', (e) => {
      from = { x: e.clientX, y: e.clientY };
      try {
        stage.setPointerCapture(e.pointerId);
      } catch {
        /* capture is a nicety */
      }
    });
    stage.addEventListener('pointercancel', () => (from = null));
    stage.addEventListener('pointerup', (e) => {
      const d = from && swipeDir(e.clientX - from.x, e.clientY - from.y);
      from = null;
      if (d) pick?.(d);
    });
  }
  try {
    let first = true;
    for (let tr = st.next(); tr; tr = st.next()) {
      // The stage is empty here (cleared after each answer), so its size is the room the framed symbol has.
      // No frame for the faint-letters check (engine/paint): it measures contrast, not crowding.
      const size = o.sizePx(tr.lineIdx);
      const room = o.engine || o.paint ? size : Math.min(stage.clientWidth || window.innerWidth, document.documentElement.clientWidth || window.innerWidth, stage.clientHeight || window.innerHeight);
      const e = isPreviewChart(chart) ? framedSymbol(tr.dir, size, room) : optotype(tr.dir as Dir, size, room);
      e.setAttribute('data-testid', 'optotype');
      e.setAttribute('data-dir', tr.dir);
      e.setAttribute('data-line', o.name(tr.lineIdx));
      e.setAttribute('data-trial', String(st.history().length));
      o.paint?.(e, tr.lineIdx);
      stage.replaceChildren(e);
      if (!o.quiet) progress.textContent = o.name(tr.lineIdx);
      if (lv && rules) lv.update(st.history(), tr.lineIdx, rules);
      // Taps count from the moment the E is drawn, even while the intro still plays: a slow or stuck clip
      // (iPhone with the mic open) must never lock the pad. A tap during the intro cuts the intro short.
      let answered = false;
      const answer = new Promise<Pick>((resolve, reject) => {
        pick = (v) => ((answered = true), resolve(v));
        ctx.signal.addEventListener('abort', () => reject(new Aborted()), { once: true });
        if (sampling && !(first && o.intro)) void scriptedAnswer(tr as { lineIdx: number; dir: Dir }, o.step, caption, ctx.signal).then(pick, () => {});
      });
      if (first) {
        if (o.intro) {
          const intro = say(ctx, o.intro).catch((err) => {
            if (err instanceof Aborted) throw err;
          });
          await Promise.race([intro, answer.then(() => stopSpeaking())]);
          if (sampling && !answered) void scriptedAnswer(tr as { lineIdx: number; dir: Dir }, o.step, caption, ctx.signal).then(pick ?? (() => {}), () => {});
        }
        voice?.start();
        if (voice && !status.textContent) status.textContent = tx(chart === 'letters' ? 'opt.sayLetters' : 'voice.say');
      }
      first = false;
      if (!answered) beep();
      const a = await answer;
      pick = null;
      if (a !== 'undo') buzz('accept'); // any input path: voice, tap, key or swipe
      if (a === 'undo') st.undo();
      else if (typeof a === 'object') {
        if (st.history().length) st.undo(); // "no, left": the previous E gets the new answer
        st.answer(a.fix);
      } else st.answer(a);
      stage.replaceChildren();
      await wait(FAST ? 20 : 180, ctx.signal);
      if (status.dataset.state === 'heard' || status.dataset.state === 'unclear') {
        status.dataset.state = 'listening';
        status.textContent = `● ${tx('voice.listening')}`;
      }
    }
  } finally {
    document.removeEventListener('keydown', onKey);
    clearTimeout(flashTimer);
    voice?.stop();
  }
  const r = st.result();
  return { idx: r.line ? lineIndex(r.line) : null, trials: r.trials, borderline: !!o.borderlineAt && !o.engine && isBorderline(st, o.borderlineAt), limited: !!r.limited };
}

/** Sample run: Amma sees every E down to her scripted line and says "can't see" below it. Shown as a caption, then answered. */
async function scriptedAnswer(tr: { lineIdx: number; dir: Dir }, step: string, caption: HTMLElement, signal: AbortSignal): Promise<Answer> {
  const a: Answer = tr.lineIdx <= (SAMPLE_SEES[step] ?? -1) ? tr.dir : 'cantsee';
  await wait(samplePause(450), signal);
  caption.textContent = sampleSays(sampleWord(a));
  await wait(samplePause(450), signal);
  return a;
}

async function pinholeScreen(ctx: Ctx, eye: 'right' | 'left', pxPerMm: number, distanceMm: number): Promise<EyeScore | null> {
  const start = h('button', { class: 'primary', 'data-testid': 'pin-start' }, tx('pin.start'));
  const skip = h('button', { class: 'link', 'data-testid': 'pin-skip' }, tx('common.skip'));
  const slot = h('div', { class: 'go-slot', 'data-testid': 'go-slot' });
  screen(
    `check/pinhole-${eye}-intro`,
    h('main', { class: 'form' }, h('p', { class: 'eyebrow' }, tx(eye === 'right' ? 'eye.right' : 'eye.left')), pinholeArt(), h('h1', { tabindex: -1 }, tx('pin.title')), h('p', {}, tx('pin.body')), slot, start, skip),
  );
  // The person is at the mark: "start" or "skip" by voice, or a long countdown (time to make the hole), never a walk back.
  const spoken = say(ctx, 'pin.body').catch(() => {});
  const go = await handsFree(ctx, { seconds: PINHOLE_S, slot, start, skip, hint: 'go.pin', spoken: voiceOn() && activeChart() !== 'pictures' ? spoken.then(() => say(ctx, 'go.pin')).catch(() => {}) : spoken });
  stopSpeaking();
  return go === 'go' ? acuityTest(ctx, eye, pxPerMm, distanceMm, true) : null;
}

function pinholeArt() {
  return svg(`<svg class="pin-art" viewBox="0 0 100 60" aria-hidden="true"><rect x="20" y="8" width="60" height="44" rx="3" class="paper"/><circle cx="50" cy="30" r="2.2" class="hole"/><path d="M78 6l14-6" class="pen"/></svg>`);
}

// ---------- Result ----------

// ---------- Reading check (40 cm, both eyes) ----------

async function nearScreen(ctx: Ctx, pxPerMm: number): Promise<Person['near'] | null> {
  const start = h('button', { class: 'primary', 'data-testid': 'near-start' }, tx('near.start'));
  const skip = h('button', { class: 'link', 'data-testid': 'near-skip' }, tx('common.skip'));
  screen('check/near-intro', h('main', { class: 'form' }, h('p', { class: 'eyebrow' }, tx('near.label')), nearArt(), h('h1', { tabindex: -1 }, tx('near.title')), h('p', {}, tx('near.body')), start, skip));
  // The person is still at the 3 m mark: a chime (any language) says the distance part is over, then the clip says what next.
  if (!sampling) chime();
  let left = false;
  void wait(sampling || FAST ? 0 : 650, ctx.signal).then(() => (left ? undefined : say(ctx, 'near.body'))).catch(() => {});
  const go = await Promise.race([clicked(start, ctx.signal).then(() => true), clicked(skip, ctx.signal).then(() => false)]);
  left = true;
  stopSpeaking();
  if (!go) return null;
  // The staircase walks 7 steps; at 40 cm they are the N sizes 24 … 5 (same index as the Snellen lines).
  const r = await optoTest(ctx, {
    step: 'near',
    label: tx('near.label'),
    seedOff: 4,
    intro: null,
    sizePx: (i) => letterHeightMm(nearEquivalent(NEAR_SIZES[i]).logmar, NEAR_MM) * pxPerMm,
    name: (i) => `N${NEAR_SIZES[i]}`,
  });
  return { n: r.idx === null ? null : NEAR_SIZES[r.idx], trials: r.trials };
}

function nearArt() {
  return svg(`<svg class="near-art" viewBox="0 0 120 50" aria-hidden="true"><circle cx="12" cy="25" r="9" class="head"/><path d="M22 25H98" class="ruler"/><rect x="98" y="10" width="14" height="30" rx="3" class="phone"/><text x="60" y="18" text-anchor="middle" class="dist-label">40 cm</text></svg>`);
}

// ---------- Questions answered by voice or tap ----------

interface Choice<T> {
  value: T;
  text: string;
  testid: string;
  cls?: string;
}

/** One question, big buttons, spoken answers too. "Unclear" speech re-asks; after two misses it points to the buttons. */
async function ask<T>(
  ctx: Ctx,
  o: { step: string; label: string; art?: Node | null; q: string; qKey: CopyKey; qVars?: Record<string, string>; choices: Choice<T>[]; parse: (alts: string[], l: Lang) => T | null; hint: CopyKey; gridClass?: string },
): Promise<T> {
  const status = h('p', { class: 'voice-status', 'data-testid': 'voice-status', 'aria-live': 'polite' });
  const caption = h('p', { class: 'caption', 'data-testid': 'caption' });
  let done: ((v: T) => void) | null = null;
  const buttons = o.choices.map((c) => h('button', { class: `choice ${c.cls ?? ''}`, 'data-testid': c.testid, onclick: () => done?.(c.value) }, c.text));
  let speaking = false;
  /** True while the question itself is read out: the mic stays open so a fast reader can answer at once (barge-in). */
  let reading = false;
  const talk = async (key: CopyKey, vars?: Record<string, string>) => {
    speaking = true;
    voice?.pause();
    try {
      await say(ctx, key, vars);
    } finally {
      speaking = false;
      if (!ctx.signal.aborted) voice?.resume();
    }
  };
  const qWords = new Set(echoWords(o.q));
  const voice =
    voiceOn()
      ? new VoiceInput<T>(ctx.lang, o.parse, {
          // While the question plays, the phone may hear its own voice. Only a short phrase that is not made of the
          // question's own words counts; anything else is dropped without a "didn't catch that".
          ignore: (text) => reading && isEcho(text, qWords),
          onAnswer: (v) => {
            if (!speaking) (buzz('accept'), done?.(v));
          },
          onUnclear: (misses, text) => {
            if (speaking || reading) return;
            buzz('again');
            status.dataset.state = 'unclear';
            status.textContent = tx(misses >= 2 ? 'voice.tap' : 'voice.again') + heardNote(text);
            againTone(); // shown, not spoken: the mic stays open so the answer can come at once
          },
          onState: (s, detail) => {
            if (s === 'error' && (detail === 'not-allowed' || detail === 'service-not-allowed')) {
              status.dataset.state = 'blocked';
              status.textContent = tx('voice.blocked');
            } else if (s === 'error' && detail === 'down') {
              status.dataset.state = 'blocked';
              status.textContent = tx('voice.down');
            } else if (s === 'listening' && status.dataset.state !== 'unclear') {
              status.dataset.state = 'listening';
              status.textContent = `● ${tx('voice.listening')} · ${tx(o.hint)}`;
            }
          },
        })
      : null;
  screen(
    `check/${o.step}`,
    h('main', { class: 'form ask', 'data-voice': voice ? 'on' : 'off' }, h('p', { class: 'eyebrow' }, o.label), o.art ?? null, h('h1', { tabindex: -1, 'data-testid': 'question' }, o.q), voice && status, sampling && caption, h('div', { class: `choices ${o.gridClass ?? ''}` }, ...buttons)),
  );
  try {
    // Buttons work while the question is still being read out; a tap cuts the reading short.
    let answered = false;
    let startSample = () => {};
    const answer = new Promise<T>((resolve, reject) => {
      done = (v) => ((answered = true), resolve(v));
      startSample = () => {
        if (!sampling || answered) return;
        const no = o.choices.find((c) => c.value === false);
        if (no) void wait(samplePause(500), ctx.signal).then(() => (caption.textContent = sampleSays(no.text)), () => {}).then(() => wait(samplePause(500), ctx.signal)).then(() => resolve(no.value), () => {});
      };
      ctx.signal.addEventListener('abort', () => reject(new Aborted()), { once: true });
    });
    if (!sampling) voice?.start(); // listening from the start: the person may answer before the question ends
    reading = true;
    const read = say(ctx, o.qKey, o.qVars)
      .catch((err) => {
        if (err instanceof Aborted) throw err;
      })
      .finally(() => (reading = false));
    await Promise.race([read, answer.then(() => stopSpeaking())]);
    reading = false;
    if (!answered) {
      if (sampling) voice?.start();
      startSample();
    }
    return await answer;
  } finally {
    done = null;
    voice?.stop();
    stopSpeaking();
  }
}

const yesNo = (prefix: string): Choice<boolean>[] => [
  { value: true, text: tx('common.yes'), testid: `${prefix}-yes`, cls: 'yes' },
  { value: false, text: tx('common.no'), testid: `${prefix}-no`, cls: 'no' },
];
const parseYN = (alts: string[], l: Lang) => {
  const v = firstClear(alts, l, parseYesNo);
  return v === null ? null : v === 'yes';
};

async function flagsScreen(ctx: Ctx): Promise<NonNullable<Person['flags']>> {
  const out: NonNullable<Person['flags']> = {};
  for (const k of FLAGS) {
    const key = `flags.${k}` as CopyKey;
    out[k] = await ask(ctx, { step: `flags-${k}`, label: tx('flags.title'), q: tx(key), qKey: key, choices: yesNo('flag'), parse: parseYN, hint: 'voice.yesno' });
    await wait(FAST ? 20 : 60, ctx.signal);
  }
  return out;
}

async function extrasOffer(ctx: Ctx): Promise<boolean> {
  const start = h('button', { class: 'primary', 'data-testid': 'extra-start' }, tx('extra.start'));
  const skip = h('button', { class: 'link', 'data-testid': 'extra-skip' }, tx('extra.skip'));
  screen('check/extras', h('main', { class: 'form' }, h('h1', { tabindex: -1 }, tx('extra.title')), h('p', {}, tx('extra.body')), start, skip));
  const go = await Promise.race([clicked(start, ctx.signal).then(() => true), clicked(skip, ctx.signal).then(() => false)]);
  return go;
}

/** Six generated plates; the first is a control everyone should read. -1 = "can't see". */
async function colourTest(ctx: Ctx): Promise<Person['colour']> {
  const plates = plateSet(SEED ? Number(SEED) : Math.floor(Math.random() * 1e9));
  const answers: (number | null)[] = [];
  const parse = (alts: string[], l: Lang) => {
    const d = firstClear(alts, l, parseDigit);
    if (d !== null) return d;
    const p = parseAlternatives(alts, l);
    return p.kind === 'answer' && p.answer === 'cantsee' ? -1 : null;
  };
  for (const [i, plate] of plates.entries()) {
    const art = svg(plate.svg);
    art.classList.add('plate');
    art.setAttribute('data-testid', 'plate');
    art.setAttribute('data-digit', String(plate.digit));
    art.setAttribute('data-kind', plate.kind);
    const choices: Choice<number>[] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ value: n, text: String(n), testid: `digit-${n}` }));
    choices.push({ value: -1, text: tx('ans.cantsee'), testid: 'digit-none', cls: 'none' });
    const v = await ask(ctx, { step: `colour-${i + 1}`, label: `${tx('colour.label')} ${i + 1}/${plates.length}`, art, q: tx('colour.title'), qKey: 'colour.title', choices, parse, hint: 'voice.number', gridClass: 'digits' });
    answers.push(v < 0 ? null : v);
  }
  return scoreColour(answers, plates).result;
}

async function amslerQ(ctx: Ctx, eye: 'right' | 'left', pxPerMm: number): Promise<boolean> {
  const key: CopyKey = eye === 'right' ? 'amsler.qRight' : 'amsler.qLeft';
  // Standard Amsler chart: 10 cm square of 5 mm squares, read at about 30–40 cm. Capped to the screen width.
  const side = Math.min(100 * pxPerMm, window.innerWidth * 0.9, 420);
  let lines = '';
  for (let i = 0; i <= 20; i++) lines += `<path d="M${i * 5} 0V100M0 ${i * 5}H100"/>`;
  const art = svg(`<svg class="amsler" viewBox="-1 -1 102 102" width="${side}" height="${side}" aria-hidden="true"><g stroke="#000" stroke-width="0.35">${lines}</g><circle cx="50" cy="50" r="1.4" fill="#000"/></svg>`);
  return ask(ctx, { step: `amsler-${eye}`, label: tx(eye === 'right' ? 'eye.right' : 'eye.left'), art, q: tx(key), qKey: key, choices: yesNo('amsler'), parse: parseYN, hint: 'voice.yesno' });
}

async function dialQ(ctx: Ctx, eye: 'right' | 'left'): Promise<boolean> {
  const key: CopyKey = eye === 'right' ? 'dial.qRight' : 'dial.qLeft';
  // Astigmatism fan: 12 spokes of three parallel lines, 15° apart, all identical. Darker-looking spokes hint at astigmatism.
  let spokes = '';
  for (let k = 0; k < 12; k++) {
    const a = (k * 15 * Math.PI) / 180;
    for (const off of [-2.2, 0, 2.2]) {
      const ox = Math.sin(a) * off, oy = Math.cos(a) * off; // perpendicular to the spoke (cos a, −sin a)
      const x1 = 50 + Math.cos(a) * 12 + ox, y1 = 50 - Math.sin(a) * 12 + oy, x2 = 50 + Math.cos(a) * 46 + ox, y2 = 50 - Math.sin(a) * 46 + oy;
      spokes += `<path d="M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}M${(100 - x1).toFixed(2)} ${(100 - y1).toFixed(2)}L${(100 - x2).toFixed(2)} ${(100 - y2).toFixed(2)}"/>`;
    }
  }
  const art = svg(`<svg class="dial" viewBox="0 0 100 100" aria-hidden="true" data-testid="dial"><g stroke="#000" stroke-width="0.8" shape-rendering="geometricPrecision">${spokes}</g></svg>`);
  return ask(ctx, { step: `dial-${eye}`, label: tx(eye === 'right' ? 'eye.right' : 'eye.left'), art, q: tx(key), qKey: key, choices: yesNo('dial'), parse: parseYN, hint: 'voice.yesno' });
}

/** The extra checks before this run at reading distance. Prop the phone up again and walk back; "start" or the countdown begins. */
async function backToMark(ctx: Ctx, distanceMm: number) {
  const vars = { d: String(Math.round(distanceMm / 100) / 10) };
  const start = h('button', { class: 'primary', 'data-testid': 'mark-start' }, tx('go.now'));
  const slot = h('div', { class: 'go-slot', 'data-testid': 'go-slot' });
  screen('check/duo-mark', h('main', { class: 'form cover' }, distanceArt(Math.abs(distanceMm - 3000) < 1), h('h1', { tabindex: -1, 'data-testid': 'mark-title' }, tx('go.stepBack', vars)), h('p', {}, tx('dist.prop')), slot, start));
  const spoken = say(ctx, 'go.stepBack', vars).catch(() => {});
  await handsFree(ctx, { seconds: MARK_AGAIN_S, slot, start, hint: 'go.voice', spoken: voiceOn() && activeChart() !== 'pictures' ? spoken.then(() => say(ctx, 'go.voice')).catch(() => {}) : spoken, countNow: true });
  stopSpeaking();
}

/**
 * Red-green check, one eye at a time (the better eye would hide the other). Same-size black E's on a red and a green
 * half at the 6/12 size at the test distance. The answer is only a hint on the result screen, never scored.
 */
async function duoQ(ctx: Ctx, eye: 'right' | 'left', pxPerMm: number, distanceMm: number): Promise<Duo> {
  const key: CopyKey = eye === 'right' ? 'duo.qRight' : 'duo.qLeft';
  const size = letterHeightMm(lineByName('6/12').logmar, distanceMm) * pxPerMm;
  const half = (cls: string, dirs: Dir[]) => h('div', { class: `duo-half ${cls}` }, ...dirs.map((d) => optotype(d, size)));
  const art = h('div', { class: 'duo', 'data-testid': 'duo', 'aria-hidden': 'true' }, half('red', ['right', 'up']), half('green', ['right', 'up']));
  const choices: Choice<Duo>[] = (['red', 'green', 'same'] as const).map((v) => ({ value: v, text: tx(`duo.${v}` as CopyKey), testid: `duo-${v}`, cls: `duo-${v}` }));
  return ask(ctx, { step: `duo-${eye}`, label: tx(eye === 'right' ? 'eye.right' : 'eye.left'), art, q: tx(key), qKey: key, choices, parse: parseDuoAlternatives, hint: 'voice.duo' });
}

function resultScreen(id: string) {
  const p = getPeople().find((x) => x.id === id);
  if (!p) return home();
  const wantSlip = location.hash.endsWith('/slip'); // from the home follow-up card
  renderResult(p, false, `result/${id}`);
  if (wantSlip) setTimeout(() => window.print(), 50);
}

function sharedScreen(code: string) {
  const p = decodeResult(code);
  if (p) return renderResult(p, true, `r/${code}`);
  flow?.abort();
  screen('r', h('main', { class: 'result' }, h('a', { class: 'back', href: '#/' }, `‹ ${tx('common.home')}`), h('p', { class: 'light red', 'data-testid': 'bad-link' }, tx('res.badLink'))));
}

function download(name: string, body: string, type: string) {
  const a = h('a', { href: URL.createObjectURL(new Blob([body], { type })), download: name });
  document.body.append(a);
  a.click();
  setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 1000);
}

/** "See what <name> sees": the bus board blurred to the worse eye, next to a sharp one. Only when an eye did not pass. */
function simulatePanel(p: Person, passLine: string) {
  const tested = [p.right, p.left].filter((e): e is EyeResult => !!e);
  if (!tested.some((e) => !eyePasses(e, passLine))) return null;
  const worse = tested.reduce((a, b) => (b.logmar > a.logmar ? b : a));
  // The pinhole did not help (or an eye sees nothing of the chart): glasses may not fix it, so do not promise them. Same rule as the red light.
  const noGlasses = tested.some((e) => !eyePasses(e, passLine) && (e.pinhole ? !pinholeHelps(e) : e.line === null));
  const afterKey: CopyKey = noGlasses ? 'sim.doctor' : 'sim.glasses';
  const pane = (label: string, blur: number, testId: string) =>
    h('figure', { class: 'sim-pane', 'data-testid': testId }, svg(sceneSvg(blur)), h('figcaption', {}, label));
  const rg = p.colour === 'possible-rg';
  const colourPane = (label: string, deutan: boolean, testId: string) =>
    h('figure', { class: 'sim-pane sim-small', 'data-testid': testId }, svg(coloursSvg(deutan, { red: tx('sim.red'), green: tx('sim.green') })), h('figcaption', {}, label));
  return h(
    'section',
    { class: 'sim', 'data-testid': 'sim' },
    h('h2', {}, tx('sim.title', { name: p.name })),
    h('p', { class: 'sr-only', 'data-testid': 'sim-alt' }, tx('sim.alt', { name: p.name, now: tx('sim.now'), after: tx(afterKey) })),
    h('div', { class: 'sim-row', 'aria-hidden': 'true' }, pane(tx('sim.now'), blurPx(worse.logmar), 'sim-now'), pane(tx(afterKey), 0, 'sim-after')),
    rg &&
      h(
        'div',
        { 'data-testid': 'sim-colour' },
        h('h3', {}, tx('sim.colourTitle')),
        h('p', { class: 'sr-only' }, tx('sim.colourAlt')),
        h('div', { class: 'sim-row', 'aria-hidden': 'true' }, colourPane(tx('sim.colourNormal'), false, 'sim-colour-normal'), colourPane(tx('sim.colourRg'), true, 'sim-colour-rg')),
      ),
    ...simExtras(p, passLine, tested, tx as FuTx),
    h('p', { class: 'hint' }, tx('sim.foot')),
  );
}

function remindDownload(p: Person, due: Date) {
  download(
    `eye-recheck-${due.toISOString().slice(0, 10)}.ics`,
    icsEvent({ uid: `${p.id}-${due.toISOString().slice(0, 10)}@eye-check`, date: due, title: tx('share.icsTitle', { name: p.name }), note: tx('share.icsNote') }),
    'text/calendar',
  );
}

/** The estimated glasses card; answering "were the glasses on?" saves it and redraws the card in place. */
function glassesCard(p: Person, passLine: string, shared: boolean, tested: Date): HTMLElement {
  const card: HTMLElement = rxCard(p, {
    tx,
    passLine,
    rx: shared ? undefined : p.rx,
    date: tested.toLocaleDateString(langInfo(lang()).bcp47, { day: 'numeric', month: 'short', year: 'numeric' }),
    onWorn: (worn) => {
      setRxWorn(p.id, worn);
      const fresh = getPeople().find((x) => x.id === p.id);
      if (fresh) card.replaceWith(glassesCard(fresh, passLine, shared, tested));
    },
  });
  return card;
}

function renderResult(p: Person, shared: boolean, step: string) {
  flow?.abort();
  setLangAttr();
  const passLine = getSettings().passLine;
  const light = capLight(p, personLight(p, passLine));
  const isUrgent = urgent(p);
  const eyeRow = (eye: 'right' | 'left') => {
    const e = p[eye];
    const ok = eyePasses(e, passLine);
    return h(
      'div',
      { class: `eye-row ${e?.borderline ? 'edge' : ok ? 'ok' : 'low'}`, 'data-testid': `res-${eye}` },
      h('span', { class: 'eye-name' }, tx(eye === 'right' ? 'eye.right' : 'eye.left')),
      h('strong', {}, e ? (e.line ?? tx('res.notseen')) : '—'),
      e?.line && h('small', { class: 'alt', 'data-testid': `alt-${eye}` }, acuityAlt(e.line)),
      e?.limited && e.line && h('small', { class: 'alt', 'data-testid': `limited-${eye}` }, tx('acc.orBetter', { line: e.line })),
      e?.borderline && h('small', { class: 'edge-tag', 'data-testid': `edge-${eye}` }, tx('acc.tag')),
      // Re-run only this eye. Not on a shared link (someone else's phone) and not in the sample.
      e?.borderline && !shared && !sampling && h('button', { class: 'secondary again', type: 'button', 'data-testid': `retest-${eye}`, onclick: () => (location.hash = `#/retest/${p.id}/${eye}`) }, tx('acc.again')),
      e?.pinhole && h('span', { class: 'pin' }, tx('res.pinhole', { line: e.pinhole.line ?? tx('res.notseen') })),
    );
  };
  // Chart green but an eye is borderline: "check this eye again", unless the grid note is the bigger worry.
  const doctor = needsDoctor(p, passLine);
  const gridWorry = !!(p.amsler?.right || p.amsler?.left);
  const borderHead = onlyBorderline(p, passLine) && !gridWorry && !isUrgent;
  const head: Record<typeof light, [CopyKey, CopyKey]> = {
    green: ['res.green', 'res.greenNext'],
    amber: borderHead || onlyBorderline(p, passLine) || verdict(p, passLine) === 'green' ? (borderHead ? ['acc.head', 'acc.next'] : isCappedChart(p.chart) ? ['opt.head', 'opt.headNext'] : ['res.grid', 'res.gridNext']) : ['res.amber', 'res.amberNext'],
    red: isUrgent ? ['res.urgent', 'res.urgentNext'] : ['res.red', 'res.redNext'],
  };
  const eyeName = (e: 'right' | 'left') => tx(e === 'right' ? 'eye.right' : 'eye.left').toLowerCase();
  const both = (r?: { right?: boolean; left?: boolean }) => [r?.right && 'right', r?.left && 'left'].filter(Boolean) as ('right' | 'left')[];
  const notes: [string, string][] = [];
  if (p.flags?.diabetes) notes.push(['diabetes', tx('res.diabetes')]);
  if (p.colour) notes.push(['colour', tx(p.colour === 'normal' ? 'res.colourOk' : p.colour === 'possible-rg' ? 'res.colourRg' : 'res.colourUnsure')]);
  for (const e of both(p.amsler)) notes.push([`amsler-${e}`, tx('res.amsler', { eye: eyeName(e) })]);
  for (const e of both(p.dial)) notes.push([`dial-${e}`, tx('res.dial', { eye: eyeName(e) })]);
  for (const e of ['right', 'left'] as const) if (p.duo?.[e]) notes.push([`duo-${e}`, tx(DUO_NOTE[p.duo[e]!], { eye: eyeName(e) })]);
  if (p.contrast) {
    const band = contrastBand(p.contrast.logCS, p.age);
    notes.push(['contrast', tx(band === 'normal' ? 'con.ok' : band === 'reduced' ? 'con.low' : band === 'unsure' ? 'con.unsure' : 'con.low2')]);
  }
  // Hint: a slip dated over a year ago and an eye below the pass line.
  const eyeLow = (['right', 'left'] as const).some((e) => p[e] && !eyePasses(p[e], passLine));
  if (p.rx && rxOlderThanYear(p.rx) && eyeLow) notes.push(['rx-old', tx('rx.old')]);
  const near = p.near;
  const power = readerPower(p.age);
  const nearRow =
    near &&
    h(
      'section',
      { class: `near-row ${nearPasses(near.n) ? 'ok' : 'low'}`, 'data-testid': 'res-near' },
      h('strong', {}, tx('res.near', { n: near.n ? `N${near.n}` : tx('res.notseen') })),
      h('p', {}, nearPasses(near.n) ? tx('res.nearOk') : power ? tx('res.readers', { power }) : tx('res.nearYoung')),
    );
  // Glasses advice for children when glasses are the likely fix (not for urgent symptoms).
  const child = p.age !== null && p.age < 18 && light !== 'green' && !isUrgent && !borderHead && !(isCappedChart(p.chart) && verdict(p, passLine) === 'green');
  const days = followUpDays(light, isUrgent);
  const tested = p.at ? new Date(p.at) : new Date();
  const due = addDays(tested, days);
  const dateText = due.toLocaleDateString(langInfo(lang()).bcp47, { day: 'numeric', month: 'long', year: 'numeric' });
  const link = `${location.origin}${location.pathname}#/r/${encodeResult(p)}`;
  const eyeText = (e?: EyeResult) => (e ? (e.line ?? tx('res.notseen')) : '—');
  const msg = tx('share.msg', {
    name: p.name,
    head: tx(head[light][0]),
    right: eyeText(p.right),
    left: eyeText(p.left),
    near: near ? tx('share.nearPart', { n: near.n ? `N${near.n}` : tx('res.notseen') }) : '',
    link,
  });
  // For a clinic: Snellen, logMAR, N-size, in English. Sent only when the person taps the button.
  const en = (k: CopyKey) => t(k, 'en');
  const doctorMsg = clinicianSummary(p, {
    dateText: tested.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
    passLine,
    outcome: `${en(head[light][0])} ${en(head[light][1])}`,
    link,
  });
  const status = h('p', { class: 'share-status', 'aria-live': 'polite', 'data-testid': 'share-status' });
  const copyLink = async () => {
    try {
      if (navigator.share) await navigator.share({ text: msg });
      else await navigator.clipboard.writeText(link);
      status.textContent = tx('share.copied');
    } catch {
      /* the person closed the share sheet */
    }
  };
  // The calendar entry carries the name and date only, never the result.
  const remind = () => remindDownload(p, due);
  const shareBox = h(
    'section',
    { class: 'share', 'data-testid': 'share' },
    h('h2', {}, tx('share.title')),
    h(
      'div',
      { class: 'share-row' },
      h('a', { class: 'button wa', href: waLink(msg), target: '_blank', rel: 'noopener', 'data-testid': 'share-wa' }, tx('share.wa')),
      h('a', { class: 'button secondary', href: waLink(doctorMsg), target: '_blank', rel: 'noopener', 'data-testid': 'share-doctor' }, tx('share.doctor')),
      h('button', { class: 'secondary', 'data-testid': 'share-copy', onclick: () => void copyLink() }, tx('share.copy')),
      days > 0 && h('button', { class: 'secondary', 'data-testid': 'share-ics', onclick: remind }, tx('share.remind')),
    ),
    status,
  );
  const saveShared = () => {
    const copy: Person = { ...p, id: newId() };
    savePerson(copy);
    location.hash = `#/result/${copy.id}`;
  };
  // Glasses on file (preview). Phone only: not in the share link, and not shown on a shared result.
  const rxBox = h('div', { class: 'rx-box', 'data-testid': 'rx-box' });
  const hasRx = !!p.rx && !rxIsEmpty(p.rx);
  const showRx = () => {
    const open = () =>
      rxBox.replaceChildren(
        rxPanel({
          initial: p.rx,
          onSave: (r) => {
            saveRx(p.id, r);
            renderResult({ ...p, rx: r }, false, step);
          },
          onCancel: showRx,
        }),
      );
    rxBox.replaceChildren(
      p.rx && !rxIsEmpty(p.rx)
        ? h('p', { class: 'hint', 'data-testid': 'rx-line' }, rxLine(p.rx), ' ', h('button', { class: 'link', type: 'button', 'data-testid': 'rx-edit', onclick: open }, tx('rx.edit')))
        : h('button', { class: 'secondary', type: 'button', 'data-testid': 'rx-add', onclick: open }, tx('rx.add')),
    );
  };
  if (!shared) showRx();
  // Referral slip (print / save as PDF), follow-up and the person's history: this phone only, never on a shared result or the sample.
  const local = !shared && !sampling;
  const slipBtn =
    doctor &&
    h('button', { class: 'secondary', type: 'button', 'data-testid': 'slip-print', onclick: () => window.print() }, tx('slip.button'));
  if (local || shared) {
    mountSlip(
      slipElement(p, {
        tx: tx as FuTx,
        txEn: (k, v) => t(k as CopyKey, 'en', v),
        lang: lang(),
        passLine,
        light,
        headKey: head[light][0],
        nextKey: head[light][1],
        showWhere: doctor,
        appLink: `${location.origin}${location.pathname}`,
        dateText: (p.at ? new Date(p.at) : new Date()).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
        brand: BRAND,
      }),
    );
  }
  const fuCard =
    local && doctor
      ? followUpCard(p, { tx: tx as FuTx, onSave: (fu) => setFollowUp(p.id, fu), onRemind: days > 0 ? remind : undefined, onSlip: () => window.print() })
      : null;
  screen(
    step,
    h(
      'main',
      { class: 'result' },
      // Two groups: the verdict and what to do (first column on a wide screen), then the details.
      h(
        'div',
        { class: 'res-main' },
        h('a', { class: 'back', href: '#/' }, `‹ ${tx('common.home')}`),
        h('h1', { tabindex: -1 }, tx('res.title', { name: p.name })),
        shared && h('p', { class: 'hint', 'data-testid': 'shared-note' }, tx('res.shared')),
        local && h('a', { class: 'link person-edit-link', href: `#/people/${p.id}`, 'data-testid': 'person-edit' }, tx('ppl.edit')),
        h('section', { class: `light ${light}`, 'data-testid': 'light', 'data-light': light }, svg(clinicScene()), guideAvatar(), h('p', { class: 'light-head' }, tx(head[light][0])), h('p', {}, tx(head[light][1]))),
        h('div', { class: 'eyes' }, eyeRow('right'), eyeRow('left')),
        // Estimated glasses card (rx-card.ts): after the eyes, never for urgent symptoms. The old slip is phone only.
        !isUrgent &&
          glassesCard(p, passLine, shared, tested),
        isCappedChart(p.chart) && h('p', { class: 'preview-note', 'data-testid': 'preview-note' }, tx(`opt.chart.${p.chart}` as CopyKey), ' · ', tx('opt.note')),
        h('p', { class: 'hint' }, tx('res.passLine', { line: lineByName(passLine).name }), ` · ${p.distanceMm / 1000} m`),
        // What to do next comes straight after the verdict: when to check again, where to go, then slip and sharing.
        days > 0 && h('p', { class: 'recheck', 'data-testid': 'recheck' }, tx('res.recheck', { date: dateText })),
        doctor && h('p', { class: 'where' }, tx('res.where')),
        child && h('p', { class: 'counsel', 'data-testid': 'counsel' }, tx('res.child')),
        slipBtn,
        shareBox,
        fuCard,
      ),
      h(
        'div',
        { class: 'res-more' },
        nearRow,
        nearPointRow(p),
        notes.length > 0 && h('section', { class: 'notes', 'data-testid': 'notes' }, h('h2', {}, tx('res.extras')), h('ul', {}, ...notes.map(([id, text]) => h('li', { 'data-note': id }, text)))),
        local && trendBlock(p, light, tx as FuTx, langInfo(lang()).bcp47, !borderHead && !(isCappedChart(p.chart) && verdict(p, passLine) === 'green')),
        hasRx && !shared && !sampling && rxBox,
        simulatePanel(p, passLine),
        !shared &&
          !sampling &&
          h(
            'details',
            { class: 'more-tools', 'data-testid': 'more-tools' },
            h('summary', {}, tx('res.moreTools')),
            !hasRx && rxBox,
            !isUrgent && moreChecks(p),
            local && clinicBox(p, tx as FuTx, download),
          ),
        shared
          ? h('button', { class: 'primary', 'data-testid': 'save-shared', onclick: saveShared }, tx('res.save'))
          : h('button', { class: 'primary', 'data-testid': 'another', onclick: () => ((location.hash = '#/check'), undefined) }, tx('res.another')),
        disclaimer(),
      ),
    ),
  );
  void speakStep(head[light][0], tx(head[light][0]), lang());
}

// ---------- More checks from the result screen (preview): faint letters, near point ----------
// Both are hints only: they never touch the traffic light, and they stay on the phone (not in the share link).

/** Run one extra check for a saved person, store the answer on them and show their result again. */
async function runMore(p: Person, kind: 'contrast' | 'near-point') {
  flow?.abort();
  flow = new AbortController();
  const ctx: Ctx = { lang: lang(), signal: flow.signal };
  const pxPerMm = validCalibration(window.devicePixelRatio)?.pxPerMm ?? (matchMedia('(pointer: coarse)').matches ? 6.3 : 4.5);
  let release: (() => void) | null = null;
  try {
    release = await requestWakeLock();
    const patch = kind === 'contrast' ? { contrast: await contrastCheck(ctx, pxPerMm) } : { nearPoint: await nearPointCheck(ctx, pxPerMm) };
    const updated: Person = { ...(getPeople().find((x) => x.id === p.id) ?? p), ...patch };
    savePerson(updated);
    release?.();
    release = null;
    renderResult(updated, false, `result/${p.id}`);
  } catch (e) {
    if (!(e instanceof Aborted)) throw e;
  } finally {
    release?.();
    stopSpeaking();
  }
}

/** Both eyes open, one large E size at 1 m, fading greys. Greys are exact sRGB values (see contrast.ts for the phone caveats). */
async function contrastCheck(ctx: Ctx, pxPerMm: number): Promise<NonNullable<Person['contrast']>> {
  const start = h('button', { class: 'primary', 'data-testid': 'con-start' }, tx('con.start'));
  screen('check/contrast-intro', h('main', { class: 'form' }, back(), h('p', { class: 'eyebrow' }, tx('con.label')), h('h1', { tabindex: -1 }, tx('con.title')), h('p', {}, tx('con.body')), h('p', { class: 'hint' }, tx('con.bright')), start));
  void say(ctx, 'con.body').catch(() => {});
  await clicked(start, ctx.signal);
  stopSpeaking();
  unlockAudio();
  const run = new ContrastRun(SEED ? seededRng(Number(SEED) + 9) : Math.random);
  const size = letterHeightMm(CONTRAST_LOGMAR, CONTRAST_DISTANCE_MM) * pxPerMm;
  await optoTest(ctx, {
    step: 'contrast',
    label: tx('con.label'),
    seedOff: 9,
    intro: null,
    sizePx: () => size,
    name: (i) => stepLabel(i),
    engine: run,
    paint: (e, i) => {
      const g = greyFor(stepLogCS(Math.min(i, STEP_COUNT - 1)));
      e.style.color = `rgb(${g}, ${g}, ${g})`;
    },
    quiet: true,
  });
  const r = run.result();
  return { logCS: r.logCS, trials: r.trials };
}

/** Near point: camera estimate at "Blurry now", else a ruler. Resolves with the distance in cm. */
async function nearPointCheck(ctx: Ctx, pxPerMm: number): Promise<NonNullable<Person['nearPoint']>> {
  const start = h('button', { class: 'primary', 'data-testid': 'np-start' }, tx('np.start'));
  const ruler = h('button', { class: 'link', 'data-testid': 'np-ruler' }, tx('np.rulerBtn'));
  screen('check/np-intro', h('main', { class: 'form' }, back(), h('p', { class: 'eyebrow' }, tx('np.label')), h('h1', { tabindex: -1 }, tx('np.title')), h('p', {}, tx('np.body')), h('p', { class: 'hint' }, tx('np.preview')), start, ruler));
  void say(ctx, 'np.body').catch(() => {});
  const useCam = await Promise.race([clicked(start, ctx.signal).then(() => true), clicked(ruler, ctx.signal).then(() => false)]);
  stopSpeaking();
  if (!useCam) return { cm: await rulerPick(ctx, null), how: 'ruler' };

  // Small print at about N6 (6 pt) true size, a little larger so the words stay readable until they blur.
  const line = h('p', { class: 'np-line', 'data-testid': 'np-line', style: { fontSize: `${Math.round(6 * 0.3528 * pxPerMm * 1.4)}px` } }, tx('np.line'));
  const status = h('p', { class: 'hint', role: 'status', 'aria-live': 'polite', 'data-testid': 'np-status' }, tx('cam.starting'));
  const video = h('video', { playsinline: true, autoplay: true, class: 'cam-video', 'aria-hidden': 'true' });
  video.muted = true;
  const blurry = h('button', { class: 'primary', 'data-testid': 'np-blurry' }, tx('np.blurry'));
  screen('check/np-measure', h('main', { class: 'form np' }, back(), h('p', { class: 'eyebrow' }, tx('np.label')), line, status, blurry, video));
  let cam: NearCam | null = null;
  let timer = 0;
  let camFailed: CopyKey | null = null;
  void openNearCam(video).then(
    (c) => {
      if (ctx.signal.aborted) return c.stop();
      cam = c;
      status.textContent = tx('cam.noface');
      timer = window.setInterval(() => (status.textContent = tx(c.hasFace() ? 'np.face' : 'cam.noface')), 300);
    },
    () => ((camFailed = 'np.camOff'), (status.textContent = tx('np.camOff'))),
  );
  try {
    await clicked(blurry, ctx.signal);
    const cm = (cam as NearCam | null)?.distanceCm() ?? null;
    if (cm !== null) return { cm, how: 'camera' };
    return { cm: await rulerPick(ctx, camFailed ?? 'np.noface'), how: 'ruler' };
  } finally {
    clearInterval(timer);
    (cam as NearCam | null)?.stop();
    video.srcObject = null;
  }
}

/** Ruler fallback: tap the nearest distance. 50 means 50 cm or more. */
function rulerPick(ctx: Ctx, why: CopyKey | null): Promise<number> {
  return new Promise((resolve, reject) => {
    ctx.signal.addEventListener('abort', () => reject(new Aborted()), { once: true });
    const btns = RULER_CM.map((cm) => h('button', { class: 'choice', 'data-testid': `np-cm-${cm}`, onclick: () => resolve(cm) }, tx(cm === 50 ? 'np.cm50' : 'np.cm', { cm })));
    screen('check/np-ruler', h('main', { class: 'form ask' }, back(), h('h1', { tabindex: -1 }, tx('np.rulerTitle')), why && h('p', { class: 'warn', 'data-testid': 'np-why' }, tx(why)), h('p', {}, tx('np.rulerBody')), h('div', { class: 'choices np-cm' }, ...btns)));
  });
}

/** Result-screen row for the near point, with a reading-glasses suggestion from age 40 (to try, then confirm). */
function nearPointRow(p: Person) {
  const np = p.nearPoint;
  if (!np) return null;
  const add = p.age !== null && p.age >= 40 ? readingAdd(np.cm) : null;
  const advice = p.age === null || p.age < 40 ? null : add !== null ? tx('np.add', { power: formatAdd(add) }) : tx('np.noAdd');
  return h('section', { class: 'near-row ok', 'data-testid': 'res-np' }, h('strong', {}, tx(np.how === 'camera' ? 'np.resCam' : 'np.resRuler', { cm: np.cm })), advice && h('p', { 'data-testid': 'np-advice' }, advice));
}

/** Buttons for the two optional checks. */
function moreChecks(p: Person) {
  return h(
    'section',
    { class: 'more-checks', 'data-testid': 'more-checks' },
    h('h2', {}, tx('con.more')),
    h('button', { class: 'secondary', 'data-testid': 'con-open', onclick: () => void runMore(p, 'contrast') }, tx('con.btn')),
    h('button', { class: 'secondary', 'data-testid': 'np-open', onclick: () => void runMore(p, 'near-point') }, tx('np.btn')),
  );
}

// ---------- Screener ----------

const LINE_KEY: Record<ScreenLine, CopyKey> = { '6/9': 'scr.line69', '6/12': 'scr.line612', '6/18': 'scr.line618' };
const outcome = (p: Screened) => {
  if (p.right === null && p.left === null) return tx('scr.notTested');
  return refer(p) ? tx('scr.refer') : tx('scr.pass');
};

function screenerSetup(ctx: Ctx): Promise<Session> {
  const n = getSessions().length + 1;
  const group = h('input', { id: 'group', value: tx('scr.groupDefault', { n }), autocomplete: 'off', 'data-testid': 'group' });
  let line: ScreenLine = '6/9';
  const radios = SCREEN_LINES.map((l) =>
    h(
      'label',
      { class: 'radio' },
      h('input', { type: 'radio', name: 'line', value: l, checked: l === line, 'data-testid': `line-${l.replace('/', '-')}`, onchange: () => (line = l) }),
      h('span', {}, tx(LINE_KEY[l])),
    ),
  );
  const start = h('button', { class: 'primary', 'data-testid': 'scr-start' }, tx('scr.start'));
  const picker = chartPicker(tx);
  const past = getSessions().slice(-5).reverse();
  screen(
    'check/screen-setup',
    h(
      'main',
      { class: 'form' },
      back(),
      h('h1', { tabindex: -1 }, tx('scr.title')),
      h('p', {}, tx('scr.body')),
      h('label', { for: 'group' }, tx('scr.group')),
      group,
      h('fieldset', { class: 'radios' }, h('legend', {}, tx('scr.line')), ...radios),
      picker,
      start,
      past.length > 0 &&
        h('section', { class: 'people' }, h('h2', {}, tx('scr.past')), ...past.map((x) => h('a', { class: 'person', href: `#/screen/${x.id}`, 'data-testid': 'session' }, h('span', {}, `${x.group} · ${x.people.length}`)))),
    ),
  );
  return clicked(start, ctx.signal).then(() => ({
    id: newId(),
    group: group.value.trim() || tx('scr.groupDefault', { n }),
    passLine: line,
    distanceMm: getSettings().distanceMm,
    at: new Date().toISOString(),
    people: [],
  }));
}

function nextPersonScreen(ctx: Ctx, s: Session): Promise<Screened | null> {
  const n = s.people.length + 1;
  const name = h('input', { id: 'name', value: `${tx('who.name')} ${n}`, autocomplete: 'off', 'data-testid': 'name' });
  const age = h('input', { id: 'age', type: 'number', inputmode: 'numeric', min: '1', max: '110', placeholder: '—', 'data-testid': 'age' });
  const test = h('button', { class: 'primary', 'data-testid': 'scr-test' }, tx('scr.test'));
  const finish = h('button', { class: 'secondary', 'data-testid': 'scr-finish' }, tx('scr.finish'));
  const last = s.people[s.people.length - 1];
  screen(
    `check/screen-who-${n}`,
    h(
      'main',
      { class: 'form' },
      h('p', { class: 'eyebrow' }, `${s.group} · ${s.passLine}`),
      last && h('p', { class: `last ${refer(last) ? 'low' : 'ok'}`, 'data-testid': 'scr-last' }, tx('scr.last', { name: last.name, outcome: outcome(last) })),
      h('h1', { tabindex: -1 }, tx('scr.who')),
      h('label', { for: 'name' }, tx('who.name')),
      name,
      h('label', { for: 'age' }, tx('who.age')),
      age,
      test,
      s.people.length > 0 && finish,
    ),
  );
  name.select();
  return Promise.race([
    clicked(test, ctx.signal).then(() => ({ name: name.value.trim() || `${tx('who.name')} ${n}`, age: ageOf(age.value), right: null, left: null }) as Screened),
    clicked(finish, ctx.signal).then(() => null),
  ]);
}

async function runScreener() {
  flow?.abort();
  flow = new AbortController();
  const ctx: Ctx = { lang: lang(), signal: flow.signal };
  let release: (() => void) | null = null;
  try {
    const s = await screenerSetup(ctx);
    if (isPreviewChart(activeChart())) s.chart = activeChart() as 'letters' | 'pictures';
    const pxPerMm = validCalibration(window.devicePixelRatio)?.pxPerMm ?? (await cardScreen(ctx));
    s.distanceMm = await distanceScreen(ctx);
    const fit = planLines(pxPerMm, window.devicePixelRatio || 1, s.distanceMm);
    release = await requestWakeLock();
    for (;;) {
      const p = await nextPersonScreen(ctx, s);
      if (!p) break;
      const n = s.people.length + 1;
      for (const eye of ['right', 'left'] as const) {
        await coverScreen(ctx, eye, `p${n}-`);
        const r = await optoTest(ctx, {
          step: `p${n}-eye-${eye}`,
          label: `${p.name} · ${tx(eye === 'right' ? 'eye.right' : 'eye.left')}`,
          seedOff: n * 2 + (eye === 'left' ? 1 : 0),
          intro: null,
          sizePx: (i) => fit.lines[i].heightCss,
          name: (i) => LINES[i].name,
          stair: { mode: 'fixed', fixedLine: s.passLine, perLine: SCREEN_PER_LINE, passNeeded: SCREEN_PASS_NEEDED },
          swipe: !s.chart,
          chart: s.chart ?? 'e',
          borderlineAt: s.chart ? undefined : s.passLine,
        });
        p[eye] = r.idx !== null && !r.borderline;
        // A shaky pass is a retest, stored as "not passed" so an older reader still refers it.
        if (r.idx !== null && r.borderline) p.retest = { ...p.retest, [eye]: true };
      }
      s.people.push(p);
      saveSession(s);
    }
    saveSession(s);
    release?.();
    release = null;
    location.hash = `#/screen/${s.id}`;
  } catch (e) {
    if (!(e instanceof Aborted)) throw e;
  } finally {
    release?.();
    stopSpeaking();
  }
}

/** Roster cell for a referred child: went / booked / not yet, saved on the phone. (Peek: follow-up lifts attendance, see followup.ts.) */
function followCell(s: Session, p: Screened) {
  if (!refer(p)) return h('td', {});
  const opts = [['went', 'fu.went'], ['booked', 'fu.booked'], ['not-yet', 'fu.notYet']] as const;
  return h(
    'td',
    { class: 'fu-cell' },
    ...opts.map(([v, key]) =>
      h('button', { type: 'button', class: `chip${p.followUp === v ? ' on' : ''}`, 'aria-pressed': String(p.followUp === v), 'data-testid': `scr-fu-${v}`, onclick: () => ((p.followUp = v), saveSession(s), sessionScreen(s.id)) }, tx(key)),
    ),
  );
}

function sessionScreen(id: string) {
  flow?.abort();
  setLangAttr();
  const s = getSessions().find((x) => x.id === id);
  if (!s) return home();
  const sum = summary(s);
  const labels = { pass: tx('scr.pass'), refer: tx('scr.refer'), notTested: tx('scr.notTested'), retest: tx('acc.retest') };
  const cell = (p: Screened, eye: 'right' | 'left') =>
    h('td', { class: p[eye] === false ? (isRetest(p, eye) ? 'edge' : 'low') : '' }, p[eye] === null ? '—' : isRetest(p, eye) ? labels.retest : p[eye] ? labels.pass : labels.refer);
  // Referred people first, then retests: they are the list the screener acts on.
  const rank = (p: Screened) => (refer(p) ? 2 : retest(p) ? 1 : 0);
  const rows = [...s.people].sort((a, b) => rank(b) - rank(a));
  screen(
    `screen/${id}`,
    h(
      'main',
      { class: 'result' },
      h('a', { class: 'back', href: '#/' }, `‹ ${tx('common.home')}`),
      h('h1', { tabindex: -1 }, s.group),
      h('p', { class: 'hint' }, `${s.passLine} · ${acuityAlt(s.passLine)} · ${s.distanceMm / 1000} m · ${new Date(s.at).toLocaleDateString(langInfo(lang()).bcp47)}`),
      h('section', { class: `light ${sum.referred || sum.retest || s.chart ? 'amber' : 'green'}`, 'data-testid': 'scr-summary' }, h('p', { class: 'light-head' }, tx(sum.retest ? 'acc.scrSummary' : 'scr.summary', sum))),
      s.chart && h('p', { class: 'preview-note', 'data-testid': 'preview-note' }, tx(`opt.chart.${s.chart}` as CopyKey), ' · ', tx('opt.note')),
      sum.referred > 0 && !s.chart && h('p', { class: 'hint', 'data-testid': 'scr-follow' }, tx('fu.sumLine', followCounts(s))),
      h(
        'table',
        { class: 'roster', 'data-testid': 'roster' },
        h('thead', {}, h('tr', {}, h('th', {}, tx('who.name')), h('th', {}, tx('eye.right')), h('th', {}, tx('eye.left')), sum.referred > 0 && !s.chart && h('th', {}, tx('fu.rowQ')))),
        h('tbody', {}, ...rows.map((p) => h('tr', { class: refer(p) ? 'refer' : retest(p) ? 'retest' : '', 'data-testid': 'roster-row' }, h('td', {}, p.name), cell(p, 'right'), cell(p, 'left'), sum.referred > 0 && !s.chart && followCell(s, p)))),
      ),
      sum.referred > 0 && h('p', { class: 'where' }, tx('scr.referNote')),
      h('button', { class: 'secondary', 'data-testid': 'scr-csv', onclick: () => download(`${s.group.replace(/[^\p{L}\p{N}]+/gu, '-')}-${localDay(s.at)}.csv`, sessionCsv(s, labels), 'text/csv') }, tx('scr.csv')),
      disclaimer(),
    ),
  );
}

// ---------- Router ----------

/** Age from the form: a whole number 1 to 110, else not given (reader power and borderline rules use it). */
function ageOf(v: string): number | null {
  const n = Math.round(Number(v));
  return v.trim() && Number.isFinite(n) && n >= 1 && n <= 110 ? n : null;
}

/**
 * People on this phone: change a name or age, or delete a person with everything kept for them. The delete asks once,
 * in the page (no browser dialog). Opened from a result page, Back returns to that result.
 */
function peopleScreen(fromId?: string, note?: string) {
  flow?.abort();
  setLangAttr();
  const people = getPeople();
  const from = fromId ? people.find((x) => x.id === fromId) : undefined;
  const status = h('p', { class: 'share-status', 'aria-live': 'polite', 'data-testid': 'people-status' }, note ?? '');
  const date = (p: Person) => (p.at ? new Date(p.at).toLocaleDateString(langInfo(lang()).bcp47, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const row = (p: Person) => {
    const name = h('input', { id: `name-${p.id}`, value: p.name, autocomplete: 'off', maxlength: '40', 'data-testid': 'edit-name' });
    const age = h('input', { id: `age-${p.id}`, type: 'number', inputmode: 'numeric', min: '1', max: '110', placeholder: '—', value: p.age === null ? '' : String(p.age), 'data-testid': 'edit-age' });
    const confirmBox = h('div', { class: 'person-confirm', hidden: true, 'data-testid': 'delete-confirm' });
    const del = h('button', { class: 'secondary danger', 'data-testid': 'edit-delete', onclick: () => {
      confirmBox.hidden = false;
      del.hidden = true;
    } }, tx('ppl.delete'));
    confirmBox.append(
      h('p', {}, tx('ppl.confirm', { name: p.name })),
      h('div', { class: 'share-row' },
        h('button', { class: 'danger', 'data-testid': 'delete-yes', onclick: () => {
          deletePerson(p.id);
          peopleScreen(undefined, tx('ppl.deleted', { name: p.name }));
        } }, tx('ppl.yesDelete')),
        h('button', { class: 'secondary', 'data-testid': 'delete-no', onclick: () => {
          confirmBox.hidden = true;
          del.hidden = false;
        } }, tx('common.no')),
      ),
    );
    const save = h('button', { class: 'primary', 'data-testid': 'edit-save', onclick: () => {
      const next = updatePerson(p.id, { name: (name as HTMLInputElement).value, age: ageOf((age as HTMLInputElement).value) });
      if (!next) return;
      (name as HTMLInputElement).value = next.name;
      status.textContent = tx('ppl.saved');
    } }, tx('ppl.save'));
    return h('section', { class: 'person-card', 'data-testid': 'person-card', 'data-id': p.id },
      h('div', { class: 'person-fields' },
        h('label', { for: `name-${p.id}` }, tx('who.name'), name),
        h('label', { for: `age-${p.id}`, class: 'age' }, tx('who.age'), age),
      ),
      p.at && h('p', { class: 'hint' }, tx('ppl.checks', { date: date(p) })),
      h('div', { class: 'share-row' }, save, del),
      confirmBox,
    );
  };
  screen(
    from ? `people/${from.id}` : 'people',
    h('main', { class: 'result people-page' },
      from ? h('a', { class: 'back', href: `#/result/${from.id}`, 'data-testid': 'back' }, `‹ ${from.name}`) : h('a', { class: 'back', href: '#/', 'data-testid': 'back' }, `‹ ${tx('common.home')}`),
      h('h1', { tabindex: -1 }, tx('ppl.title')),
      status,
      people.length ? null : h('p', { class: 'hint', 'data-testid': 'people-none' }, tx('ppl.none')),
      // Newest first, like the home pills. Opened from one person's result: that person first.
      ...[...people].reverse().sort((a, b) => (b.id === fromId ? 1 : 0) - (a.id === fromId ? 1 : 0)).map(row),
    ),
  );
}

function route() {
  unmountSlip();
  sampling = false;
  document.body.classList.remove('sampling');
  document.getElementById('sample-banner')?.remove();
  const hash = location.hash || '#/';
  if (hash === '#/check') return void runCheck();
  // Flow screens rewrite the hash with replaceState; arriving here by reload or history means the flow is gone.
  if (hash.startsWith('#/check/')) return flow && !flow.signal.aborted ? undefined : home();
  if (hash === '#/screen') return void runScreener();
  const rt = hash.match(/^#\/retest\/(\w+)\/(right|left)$/);
  if (rt) return void runRetest(rt[1], rt[2] as 'right' | 'left');
  const sc = hash.match(/^#\/screen\/(\w+)/);
  if (sc) return sessionScreen(sc[1]);
  const r = hash.match(/^#\/r\/([A-Za-z0-9_-]+)/);
  if (r) return sharedScreen(r[1]);
  if (hash.startsWith('#/r/')) return sharedScreen('');
  if (hash === '#/speech-test') {
    flow?.abort();
    flow = new AbortController();
    stopSpeaking();
    return speechTestScreen((...n) => screen('speech-test', ...n), flow.signal);
  }
  const pp = hash.match(/^#\/people(?:\/(\w+))?$/);
  if (pp) return peopleScreen(pp[1]);
  const m = hash.match(/^#\/result\/(\w+)/);
  if (m) return resultScreen(m[1]);
  home();
}

window.addEventListener('hashchange', route);
setLangAttr();
void loadConfig();
if (SAMPLE) void runCheck(true);
else route();
registerServiceWorker();

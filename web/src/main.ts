import './styles.css';
import { BRAND } from './brand';
import { t, type CopyKey } from './i18n';
import { LANGS, type Lang } from './langs';
import { LINES, letterHeightMm, CARD_WIDTH_MM, CARD_HEIGHT_MM, lineByName } from './optics';
import { Staircase, seededRng, type Answer, type Dir } from './staircase';
import { getSettings, setSettings, validCalibration, setCalibration, savePerson, getPeople, newId, type EyeScore, type Person } from './store';
import { verdict, eyePasses } from './verdict';
import { speakStep, stopSpeaking, unlockAudio } from './speak';
import { registerServiceWorker, requestWakeLock } from './pwa';
import { beep } from './beep';
import { VoiceInput, voiceSupported, loadConfig } from './voice-input';
import { h, svg, wait, Aborted } from './ui';

const root = document.getElementById('app')!;
const params = new URLSearchParams(location.search);
const FAST = params.has('fast');
const SEED = params.get('seed');

interface Ctx {
  lang: Lang;
  signal: AbortSignal;
}

let flow: AbortController | null = null;

function lang(): Lang {
  return getSettings().lang;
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

function clicked(el: HTMLElement, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    el.addEventListener('click', () => resolve(), { once: true });
    signal.addEventListener('abort', () => reject(new Aborted()), { once: true });
  });
}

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
      h('header', { class: 'brand' }, eyeMark(), h('div', {}, h('p', { class: 'brand-name' }, BRAND), h('p', { class: 'brand-sub' }, tx('app.name')))),
      h('label', { class: 'lang' }, h('span', {}, tx('home.lang')), langSel),
      h('h1', { tabindex: -1 }, tx('app.tagline')),
      demoE(),
      h('p', { class: 'need' }, tx('home.steps')),
      h('button', { class: 'primary', 'data-testid': 'start', onclick: () => ((location.hash = '#/check'), undefined) }, tx('home.start')),
      people.length > 0 &&
        h(
          'section',
          { class: 'people' },
          ...people.map((p) => {
            const light = verdict(p, s.passLine);
            return h('a', { class: `person ${light}`, href: `#/result/${p.id}`, 'data-testid': 'person' }, h('span', { class: 'dot' }), h('span', {}, p.name));
          }),
        ),
      disclaimer(),
    ),
  );
}

function eyeMark() {
  return svg(`<svg class="mark" viewBox="0 0 40 40" aria-hidden="true"><path d="M2 20C8 10 14 6 20 6s12 4 18 14c-6 10-12 14-18 14S8 30 2 20z" fill="none" stroke="currentColor" stroke-width="2.5"/><g transform="translate(14 14)"><path d="M0 0h12v2.4H2.4v2.4H12v2.4H2.4v2.4H12V12H0z" fill="currentColor"/></g></svg>`);
}

function demoE() {
  return h('div', { class: 'demo-e', 'aria-hidden': 'true' }, optotype('left', 72));
}

// ---------- Optotype ----------

const ROT: Record<Dir, number> = { right: 0, down: 90, left: 180, up: 270 };

/** Tumbling E, 5×5 strokes, arms pointing `dir`. `sizePx` = full letter height in CSS px. */
function optotype(dir: Dir, sizePx: number) {
  const s = svg(
    `<svg viewBox="0 0 5 5" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges" aria-hidden="true"><path d="M0 0H5V1H1V2H5V3H1V4H5V5H0Z" fill="currentColor" transform="rotate(${ROT[dir]} 2.5 2.5)"/></svg>`,
  );
  return s;
}

// ---------- Check flow ----------

async function runCheck() {
  flow?.abort();
  flow = new AbortController();
  const ctx: Ctx = { lang: lang(), signal: flow.signal };
  let release: (() => void) | null = null;
  try {
    const person = await whoScreen(ctx);
    const pxPerMm = validCalibration(window.devicePixelRatio)?.pxPerMm ?? (await cardScreen(ctx));
    const distanceMm = await distanceScreen(ctx);
    person.distanceMm = distanceMm;
    release = await requestWakeLock();
    for (const eye of ['right', 'left'] as const) {
      await coverScreen(ctx, eye);
      const score = await acuityTest(ctx, eye, pxPerMm, distanceMm, false);
      person[eye] = score;
      if (!eyePasses(score, getSettings().passLine)) {
        const pin = await pinholeScreen(ctx, eye, pxPerMm, distanceMm);
        if (pin) person[eye] = { ...score, pinhole: pin };
      }
      savePerson(person);
    }
    release?.();
    release = null;
    location.hash = `#/result/${person.id}`;
  } catch (e) {
    if (!(e instanceof Aborted)) throw e;
  } finally {
    release?.();
    stopSpeaking();
  }
}

function whoScreen(ctx: Ctx): Promise<Person> {
  const n = getPeople().length + 1;
  const name = h('input', { id: 'name', value: `${tx('who.name')} ${n}`, autocomplete: 'off', 'data-testid': 'name', enterkeyhint: 'next' });
  const age = h('input', { id: 'age', type: 'number', inputmode: 'numeric', min: '1', max: '110', placeholder: '—', 'data-testid': 'age' });
  const young = h('p', { class: 'warn', hidden: true }, tx('who.young'));
  const next = h('button', { class: 'primary', 'data-testid': 'who-next' }, tx('common.next'));
  age.addEventListener('input', () => (young.hidden = !(Number(age.value) > 0 && Number(age.value) < 5)));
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
      next,
    ),
  );
  name.select();
  return clicked(next, ctx.signal).then(() => ({
    id: newId(),
    name: name.value.trim() || `${tx('who.name')} ${n}`,
    age: age.value ? Number(age.value) : null,
    at: new Date().toISOString(),
    distanceMm: getSettings().distanceMm,
  }));
}

function back() {
  return h('a', { class: 'back', href: '#/', 'data-testid': 'back' }, `‹ ${tx('common.back')}`);
}

async function cardScreen(ctx: Ctx): Promise<number> {
  const coarse = matchMedia('(pointer: coarse)').matches;
  let pxPerMm = coarse ? 6.3 : 4.5;
  const box = h('div', { class: 'card-box', 'data-testid': 'card-box' }, h('span', {}, 'ID-1 · 85.6 × 54 mm'));
  const slider = h('input', { type: 'range', min: '2', max: '12', step: '0.01', value: String(pxPerMm), 'aria-label': tx('card.title'), 'data-testid': 'card-slider' });
  const apply = () => {
    box.style.width = `${CARD_WIDTH_MM * pxPerMm}px`;
    box.style.height = `${CARD_HEIGHT_MM * pxPerMm}px`;
    slider.value = String(pxPerMm);
  };
  slider.addEventListener('input', () => ((pxPerMm = Number(slider.value)), apply()));
  const nudge = (d: number) => () => ((pxPerMm = Math.max(2, Math.min(12, pxPerMm + d))), apply());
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
  setCalibration({ pxPerMm, dpr: window.devicePixelRatio, at: new Date().toISOString() });
  return pxPerMm;
}

async function distanceScreen(ctx: Ctx): Promise<number> {
  return new Promise((resolve, reject) => {
    const render = () => {
      const d = getSettings().distanceMm;
      const three = d === 3000;
      const ready = h('button', { class: 'primary', 'data-testid': 'dist-ready', onclick: () => resolve(d) }, tx('dist.ready'));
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
          ready,
          h(
            'button',
            { class: 'link', 'data-testid': 'dist-toggle', onclick: () => (setSettings({ distanceMm: three ? 2000 : 3000 }), render()) },
            tx(three ? 'dist.small' : 'dist.use3'),
          ),
        ),
      );
    };
    ctx.signal.addEventListener('abort', () => reject(new Aborted()), { once: true });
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

async function coverScreen(ctx: Ctx, eye: 'right' | 'left') {
  const key: CopyKey = eye === 'right' ? 'eye.coverLeft' : 'eye.coverRight';
  const start = h('button', { class: 'primary', 'data-testid': 'eye-start' }, tx('eye.start'));
  screen(
    `check/cover-${eye}`,
    h(
      'main',
      { class: 'form cover' },
      h('p', { class: 'eyebrow' }, tx(eye === 'right' ? 'eye.right' : 'eye.left')),
      coverArt(eye),
      h('h1', { tabindex: -1 }, tx(key)),
      h('p', {}, tx('eye.how')),
      h('p', { class: 'hint' }, tx('eye.helper')),
      voiceToggle(),
      start,
    ),
  );
  void say(ctx, key).catch(() => {});
  await clicked(start, ctx.signal);
  unlockAudio();
}

function voiceToggle() {
  if (!voiceSupported()) return null;
  const box = h('input', { type: 'checkbox', checked: getSettings().voice, 'data-testid': 'voice-toggle' });
  box.addEventListener('change', () => setSettings({ voice: box.checked }));
  return h('label', { class: 'toggle' }, box, h('span', {}, h('strong', {}, tx('voice.label')), h('small', {}, tx('voice.privacy'))));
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

/** One eye, full staircase. Answers come from voice, the tap pad or the keyboard; all three always work. */
async function acuityTest(ctx: Ctx, eye: 'right' | 'left', pxPerMm: number, distanceMm: number, pinhole: boolean): Promise<EyeScore> {
  const st = new Staircase({ rng: SEED ? seededRng(Number(SEED) + (eye === 'left' ? 1 : 0) + (pinhole ? 2 : 0)) : Math.random });
  const stage = h('div', { class: 'stage', 'data-testid': 'stage' });
  const progress = h('p', { class: 'progress', 'data-testid': 'progress' });
  const status = h('p', { class: 'voice-status', 'data-testid': 'voice-status', 'aria-live': 'polite' });
  let pick: ((a: Pick) => void) | null = null;
  const choose = (a: Pick) => () => pick?.(a);
  const pad = h(
    'div',
    { class: 'pad', 'data-testid': 'pad' },
    ...ANSWERS.map((x) => h('button', { class: `arrow ${x.a}`, 'data-answer': x.a, 'aria-label': tx(x.key), onclick: choose(x.a) }, h('span', { 'aria-hidden': 'true' }, x.arrow), h('small', {}, tx(x.key)))),
    h('button', { class: 'cantsee', 'data-answer': 'cantsee', onclick: choose('cantsee') }, tx('ans.cantsee')),
  );
  const undo = h('button', { class: 'link undo', 'data-testid': 'undo', onclick: choose('undo') }, tx('eye.undo'));
  const onKey = (e: KeyboardEvent) => {
    const map: Record<string, Answer | 'undo'> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', ' ': 'cantsee', x: 'cantsee', Backspace: 'undo' };
    const a = map[e.key];
    if (a && pick) (e.preventDefault(), pick(a));
  };
  const word = (a: Answer) => tx(a === 'cantsee' ? 'ans.cantsee' : (`ans.${a}` as CopyKey));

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
    getSettings().voice && voiceSupported()
      ? new VoiceInput(ctx.lang, {
          onAnswer: (hd) => {
            if (!pick || speaking) return;
            status.textContent = tx(hd.correction ? 'voice.fixed' : 'voice.heard', { word: word(hd.answer) });
            status.dataset.state = 'heard';
            pick(hd.correction ? { fix: hd.answer } : hd.answer);
          },
          onUnclear: (misses) => {
            if (!pick || speaking) return;
            status.dataset.state = 'unclear';
            status.textContent = tx(misses >= 2 ? 'voice.tap' : 'voice.again');
            void talk(misses >= 2 ? 'voice.tap' : 'voice.again').catch(() => {});
          },
          onState: (s, detail) => {
            if (s === 'error' && (detail === 'not-allowed' || detail === 'service-not-allowed')) {
              status.dataset.state = 'blocked';
              status.textContent = tx('voice.blocked');
            } else if (s === 'listening' && status.dataset.state !== 'heard' && status.dataset.state !== 'unclear') {
              status.dataset.state = 'listening';
              status.textContent = `● ${tx('voice.listening')}`;
            }
          },
        })
      : null;

  screen(
    `check/${pinhole ? 'pinhole' : 'eye'}-${eye}`,
    h(
      'main',
      { class: 'test', 'data-voice': voice ? 'on' : 'off' },
      h('header', { class: 'test-top' }, h('span', {}, tx(eye === 'right' ? 'eye.right' : 'eye.left'), pinhole ? ' · ⦿' : ''), progress),
      stage,
      h('footer', {}, voice && status, pad, undo),
    ),
  );
  document.addEventListener('keydown', onKey);
  try {
    let first = true;
    for (let tr = st.next(); tr; tr = st.next()) {
      const line = LINES[tr.lineIdx];
      const px = letterHeightMm(line.logmar, distanceMm) * pxPerMm;
      const e = optotype(tr.dir, px);
      e.setAttribute('data-testid', 'optotype');
      e.setAttribute('data-dir', tr.dir);
      e.setAttribute('data-line', line.name);
      stage.replaceChildren(e);
      progress.textContent = line.name;
      if (first) {
        if (!pinhole) await say(ctx, 'eye.how').catch((err) => { if (err instanceof Aborted) throw err; });
        voice?.start();
        if (voice && !status.textContent) status.textContent = tx('voice.say');
      }
      first = false;
      beep();
      const a = await new Promise<Pick>((resolve, reject) => {
        pick = resolve;
        ctx.signal.addEventListener('abort', () => reject(new Aborted()), { once: true });
      });
      pick = null;
      if (a === 'undo') st.undo();
      else if (typeof a === 'object') {
        if (st.history().length) st.undo(); // "no, left": the previous E gets the new answer
        st.answer(a.fix);
      } else st.answer(a);
      stage.replaceChildren();
      await wait(FAST ? 20 : 250, ctx.signal);
      if (status.dataset.state === 'heard' || status.dataset.state === 'unclear') {
        status.dataset.state = 'listening';
        status.textContent = `● ${tx('voice.listening')}`;
      }
    }
  } finally {
    document.removeEventListener('keydown', onKey);
    voice?.stop();
  }
  const r = st.result();
  return { line: r.line, logmar: r.logmar, trials: r.trials };
}

async function pinholeScreen(ctx: Ctx, eye: 'right' | 'left', pxPerMm: number, distanceMm: number): Promise<EyeScore | null> {
  const start = h('button', { class: 'primary', 'data-testid': 'pin-start' }, tx('pin.start'));
  const skip = h('button', { class: 'link', 'data-testid': 'pin-skip' }, tx('common.skip'));
  screen(
    `check/pinhole-${eye}-intro`,
    h('main', { class: 'form' }, h('p', { class: 'eyebrow' }, tx(eye === 'right' ? 'eye.right' : 'eye.left')), pinholeArt(), h('h1', { tabindex: -1 }, tx('pin.title')), h('p', {}, tx('pin.body')), start, skip),
  );
  void say(ctx, 'pin.body').catch(() => {});
  const go = await Promise.race([clicked(start, ctx.signal).then(() => true), clicked(skip, ctx.signal).then(() => false)]);
  stopSpeaking();
  return go ? acuityTest(ctx, eye, pxPerMm, distanceMm, true) : null;
}

function pinholeArt() {
  return svg(`<svg class="pin-art" viewBox="0 0 100 60" aria-hidden="true"><rect x="20" y="8" width="60" height="44" rx="3" class="paper"/><circle cx="50" cy="30" r="2.2" class="hole"/><path d="M78 6l14-6" class="pen"/></svg>`);
}

// ---------- Result ----------

function resultScreen(id: string) {
  flow?.abort();
  setLangAttr();
  const p = getPeople().find((x) => x.id === id);
  if (!p) return home();
  const passLine = getSettings().passLine;
  const light = verdict(p, passLine);
  const eyeRow = (eye: 'right' | 'left') => {
    const e = p[eye];
    const ok = eyePasses(e, passLine);
    return h(
      'div',
      { class: `eye-row ${ok ? 'ok' : 'low'}`, 'data-testid': `res-${eye}` },
      h('span', { class: 'eye-name' }, tx(eye === 'right' ? 'eye.right' : 'eye.left')),
      h('strong', {}, e ? (e.line ?? tx('res.notseen')) : '—'),
      e?.pinhole && h('span', { class: 'pin' }, tx('res.pinhole', { line: e.pinhole.line ?? tx('res.notseen') })),
    );
  };
  const head: Record<typeof light, [CopyKey, CopyKey]> = {
    green: ['res.green', 'res.greenNext'],
    amber: ['res.amber', 'res.amberNext'],
    red: ['res.red', 'res.redNext'],
  };
  screen(
    `result/${id}`,
    h(
      'main',
      { class: 'result' },
      h('a', { class: 'back', href: '#/' }, `‹ ${tx('common.home')}`),
      h('h1', { tabindex: -1 }, tx('res.title', { name: p.name })),
      h('section', { class: `light ${light}`, 'data-testid': 'light', 'data-light': light }, h('p', { class: 'light-head' }, tx(head[light][0])), h('p', {}, tx(head[light][1]))),
      h('div', { class: 'eyes' }, eyeRow('right'), eyeRow('left')),
      h('p', { class: 'hint' }, tx('res.passLine', { line: lineByName(passLine).name }), ` · ${p.distanceMm / 1000} m`),
      light !== 'green' && h('p', { class: 'where' }, tx('res.where')),
      h('button', { class: 'primary', 'data-testid': 'another', onclick: () => ((location.hash = '#/check'), undefined) }, tx('res.another')),
      disclaimer(),
    ),
  );
  void speakStep(head[light][0], tx(head[light][0]), lang());
}

// ---------- Router ----------

function route() {
  const hash = location.hash || '#/';
  if (hash === '#/check') return void runCheck();
  // Flow screens rewrite the hash with replaceState; arriving here by reload or history means the flow is gone.
  if (hash.startsWith('#/check/')) return flow && !flow.signal.aborted ? undefined : home();
  const m = hash.match(/^#\/result\/(\w+)/);
  if (m) return resultScreen(m[1]);
  home();
}

window.addEventListener('hashchange', route);
setLangAttr();
void loadConfig();
route();
registerServiceWorker();

/**
 * Voice accuracy test (#/speech-test): real people say each answer word, the live recogniser (Sarvam when the server
 * has a key, else the browser's) transcribes it, and the app's own parser scores it, exactly as in a check.
 * Results stay on this phone (localStorage) until shared as text. Nothing is scored on the server.
 */
import { h } from './ui';
import { t, type CopyKey } from './i18n';
import { langInfo, type Lang } from './langs';
import { openMic, primeAudioContext } from './mic';
import { VoiceInput, parseDirection, serverSttOn } from './voice-input';
import type { Answer } from './staircase';

const KEY = 'eyecheck.speechtest';
const LANGS_TESTED: Lang[] = ['ta', 'hi', 'en', 'kn'];
const WORDS: Answer[] = ['up', 'down', 'left', 'right', 'cantsee'];
const ARROW: Record<string, string> = { up: '↑', down: '↓', left: '←', right: '→', cantsee: '?' };

export interface SpeechTrial {
  who: string;
  lang: Lang;
  want: Answer;
  heard: string;
  got: Answer | null;
  ok: boolean;
  engine: 'sarvam' | 'browser';
  at: number;
}

export function loadTrials(): SpeechTrial[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
const saveTrials = (all: SpeechTrial[]) => localStorage.setItem(KEY, JSON.stringify(all));

const word = (a: Answer, lang: Lang) => t(`ans.${a}` as CopyKey, lang);

/** Plain-text summary, per language: recognised / said, speakers, and every miss with what was heard. */
export function trialSummary(all: SpeechTrial[]): string {
  const lines = ['Acuity voice accuracy test (real speech)'];
  for (const lang of LANGS_TESTED) {
    const rows = all.filter((r) => r.lang === lang);
    if (!rows.length) continue;
    const ok = rows.filter((r) => r.ok).length;
    const who = new Set(rows.map((r) => r.who || '?')).size;
    const eng = [...new Set(rows.map((r) => r.engine))].join('+');
    lines.push(`${langInfo(lang).english}: ${ok}/${rows.length} (${Math.round((100 * ok) / rows.length)}%), ${who} speaker${who === 1 ? '' : 's'}, ${eng}`);
  }
  const misses = all.filter((r) => !r.ok);
  if (misses.length) {
    lines.push('', 'Misses:');
    for (const m of misses) lines.push(`${m.lang} ${m.want}: heard "${m.heard}" → ${m.got ?? 'nothing'}`);
  }
  return lines.join('\n');
}

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function speechTestScreen(show: (...nodes: Node[]) => void, signal: AbortSignal) {
  let lang: Lang = 'ta';
  const all = loadTrials();
  const name = h('input', { type: 'text', 'data-testid': 'sp-who', placeholder: 'Speaker name (e.g. Amma)', maxlength: '30', autocomplete: 'off' }) as HTMLInputElement;
  const langBtns = LANGS_TESTED.map((l) =>
    h('button', { type: 'button', class: 'seg-opt', 'data-testid': `sp-lang-${l}`, 'aria-pressed': String(l === lang), onclick: () => pickLang(l) }, h('b', {}, langInfo(l).native)),
  );
  const pickLang = (l: Lang) => {
    lang = l;
    for (const b of langBtns) b.setAttribute('aria-pressed', String(b.dataset.testid === `sp-lang-${l}`));
  };
  const summary = h('pre', { class: 'sp-summary', 'data-testid': 'sp-summary' }, all.length ? trialSummary(all) : 'No results yet.');
  const share = () => {
    const text = trialSummary(loadTrials());
    if (navigator.share) void navigator.share({ text }).catch(() => {});
    else void navigator.clipboard?.writeText(text);
  };
  const start = h('button', {
    class: 'primary',
    'data-testid': 'sp-start',
    onclick: () => {
      primeAudioContext();
      void openMic(); // inside the tap: one mic prompt
      void runRound(show, signal, lang, name.value.trim());
    },
  }, 'Start: 10 words');
  show(
    h(
      'main',
      { class: 'form sp' },
      h('p', { class: 'eyebrow' }, `Voice accuracy test · ${serverSttOn() ? 'Sarvam' : 'browser speech'}`),
      h('h1', { tabindex: -1 }, 'Say each word the way you would in a check'),
      h('p', { class: 'hint' }, 'Stand about 3 m from the phone. Each word shows once; say it naturally. Results stay on this phone until you share them.'),
      name,
      h('div', { class: 'chart-seg', role: 'group', 'aria-label': 'Language' }, ...langBtns),
      start,
      summary,
      h('div', { class: 'share-row' },
        h('button', { type: 'button', class: 'secondary', 'data-testid': 'sp-share', onclick: share }, 'Share results'),
        h('button', { type: 'button', class: 'link', 'data-testid': 'sp-clear', onclick: () => (saveTrials([]), (summary.textContent = 'No results yet.')) }, 'Clear'),
      ),
      h('a', { class: 'link', href: '#/' }, '‹ Home'),
    ),
  );
}

async function runRound(show: (...nodes: Node[]) => void, signal: AbortSignal, lang: Lang, who: string) {
  const queue = shuffle([...WORDS, ...WORDS]);
  const engine: SpeechTrial['engine'] = serverSttOn() ? 'sarvam' : 'browser';
  const big = h('p', { class: 'sp-word', 'data-testid': 'sp-word' });
  const sub = h('p', { class: 'hint', 'data-testid': 'sp-sub' });
  const status = h('p', { class: 'voice-status', 'data-testid': 'sp-status' }, '● Listening');
  const count = h('p', { class: 'eyebrow', 'data-testid': 'sp-count' });
  let i = 0;
  let busy = false;
  const record = (heard: string, got: Answer | null) => {
    if (busy || i >= queue.length) return;
    busy = true;
    const want = queue[i];
    const ok = got === want;
    const all = loadTrials();
    all.push({ who, lang, want, heard, got, ok, engine, at: Date.now() });
    saveTrials(all);
    status.textContent = `${ok ? '✓' : '✗'} heard “${heard}”`;
    status.dataset.state = ok ? 'heard' : 'unclear';
    setTimeout(() => {
      i++;
      busy = false;
      next();
    }, 700);
  };
  const voice = new VoiceInput(lang, parseDirection, {
    onAnswer: (v, text) => record(text, v.answer),
    onUnclear: (_m, text) => record(text, null),
  });
  const skip = h('button', { type: 'button', class: 'secondary', 'data-testid': 'sp-skip', onclick: () => ((i += 1), next()) }, 'Skip');
  const stopBtn = h('button', { type: 'button', class: 'link', 'data-testid': 'sp-stop', onclick: () => finish() }, 'Stop');
  const finish = () => {
    voice.stop();
    speechTestScreen(show, signal);
  };
  signal.addEventListener('abort', () => voice.stop(), { once: true });
  const next = () => {
    if (i >= queue.length) return finish();
    const w = queue[i];
    big.textContent = `${ARROW[w]}  ${word(w, lang)}`;
    sub.textContent = lang === 'en' ? '' : `(${word(w, 'en')})`;
    count.textContent = `${i + 1} / ${queue.length} · ${langInfo(lang).english}`;
    status.textContent = '● Listening';
    status.dataset.state = 'listening';
  };
  show(h('main', { class: 'form sp' }, count, h('h1', { tabindex: -1 }, 'Say:'), big, sub, status, h('div', { class: 'share-row' }, skip, stopBtn)));
  next();
  voice.start();
}

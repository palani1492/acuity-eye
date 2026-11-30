/**
 * Spoken yes/no and digits (red-flag questions, Amsler, dial, colour plates). Same approach as answers.ts:
 * small per-language tables with English loanwords, exact token match first, then sound key for longer words.
 * Both yes and no in one phrase → unclear (ask again). Never guess.
 */
import { soundKey } from './sound-key';
import type { Lang } from './langs';

type YN = { yes: string[]; no: string[]; digits: string[][] };

const EN: YN = {
  yes: ['yes', 'yeah', 'yep', 'yup', 'haan', 'han', 'ha', 'ok', 'okay', 'correct', 'right', 'sure'],
  no: ['no', 'nope', 'nah', 'not', 'never', 'nahi', 'illa'],
  // index 0 = zero
  digits: [['zero', 'oh'], ['one', 'won'], ['two', 'to', 'too'], ['three', 'tree'], ['four', 'for'], ['five'], ['six', 'sex'], ['seven'], ['eight', 'ate'], ['nine']],
};

const TABLES: Partial<Record<Lang, YN>> = {
  en: EN,
  ta: {
    yes: ['ஆமா', 'ஆம்', 'ஆமாம்', 'ஆமாங்க', 'ஓ', 'சரி', 'aama', 'aamaa', 'aam'],
    no: ['இல்ல', 'இல்லை', 'இல்லீங்க', 'இல்லங்க', 'கிடையாது', 'illa', 'illai'],
    digits: [['பூஜ்ஜியம்', 'சைபர்'], ['ஒன்று', 'ஒன்னு', 'ஒண்ணு'], ['இரண்டு', 'ரெண்டு'], ['மூன்று', 'மூணு'], ['நான்கு', 'நாலு'], ['ஐந்து', 'அஞ்சு'], ['ஆறு'], ['ஏழு'], ['எட்டு'], ['ஒன்பது']],
  },
  hi: {
    yes: ['हाँ', 'हां', 'हा', 'जी', 'जी हाँ', 'हाँ जी', 'ठीक', 'haan', 'ji'],
    no: ['नहीं', 'नही', 'ना', 'जी नहीं', 'nahi', 'nahin', 'na'],
    digits: [['शून्य', 'जीरो'], ['एक'], ['दो'], ['तीन'], ['चार'], ['पाँच', 'पांच'], ['छह', 'छः', 'छे'], ['सात'], ['आठ'], ['नौ']],
  },
  kn: {
    yes: ['ಹೌದು', 'ಹೌದ್', 'ಹಾ', 'ಸರಿ', 'houdu', 'haudu'],
    no: ['ಇಲ್ಲ', 'ಇಲ್ಲಾ', 'ಅಲ್ಲ', 'illa'],
    digits: [['ಸೊನ್ನೆ'], ['ಒಂದು'], ['ಎರಡು'], ['ಮೂರು'], ['ನಾಲ್ಕು'], ['ಐದು'], ['ಆರು'], ['ಏಳು'], ['ಎಂಟು'], ['ಒಂಬತ್ತು']],
  },
  te: {
    yes: ['అవును', 'ఔను', 'హా', 'సరే', 'avunu'],
    no: ['లేదు', 'కాదు', 'ledu', 'kaadu'],
    digits: [['సున్నా'], ['ఒకటి'], ['రెండు'], ['మూడు'], ['నాలుగు'], ['ఐదు'], ['ఆరు'], ['ఏడు'], ['ఎనిమిది'], ['తొమ్మిది']],
  },
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFC')
    .replace(/[.,!?।॥;:"()\-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function tables(lang: Lang): YN[] {
  return [TABLES[lang], EN].filter((t): t is YN => !!t);
}

function hit(tok: string, words: string[]): boolean {
  return words.some((w) => {
    const n = norm(w);
    if (n === tok) return true;
    const k = soundKey(w);
    return k.length >= 3 && k === soundKey(tok);
  });
}

export function parseYesNo(text: string, lang: Lang): 'yes' | 'no' | null {
  const t = norm(text);
  if (!t) return null;
  const toks = t.split(' ');
  const ts = tables(lang);
  // Multi-word phrases ("जी नहीं") first: a "no" phrase that contains a yes-word ("जी") must stay "no".
  const phrase = (ws: string[]) => ws.some((w) => w.includes(' ') && ` ${t} `.includes(` ${norm(w)} `));
  const noP = ts.some((x) => phrase(x.no));
  const yesP = ts.some((x) => phrase(x.yes));
  if (noP !== yesP) return noP ? 'no' : 'yes';
  const yes = toks.some((w) => ts.some((x) => hit(w, x.yes)));
  const no = toks.some((w) => ts.some((x) => hit(w, x.no)));
  if (yes === no) return null;
  return yes ? 'yes' : 'no';
}

/** A single digit 0–9 from speech ("5", "five", "அஞ்சு", "पाँच"). Two different digits → null. */
export function parseDigit(text: string, lang: Lang): number | null {
  const t = norm(text);
  if (!t) return null;
  const found = new Set<number>();
  for (const m of t.match(/\d/g) ?? []) found.add(Number(m));
  for (const tok of t.split(' ')) {
    if (/^\d+$/.test(tok)) continue;
    for (const x of tables(lang)) x.digits.forEach((ws, d) => hit(tok, ws) && found.add(d));
  }
  return found.size === 1 ? [...found][0] : null;
}

/** First alternative that gives a clear reply. */
export function firstClear<T>(alts: string[], lang: Lang, parse: (s: string, l: Lang) => T | null): T | null {
  for (const a of alts) {
    const v = parse(a, lang);
    if (v !== null) return v;
  }
  return null;
}

/** Extra words for "start the next eye" / "wait" (hands-free between eyes). Yes counts as go, no as wait. */
type GoWords = { go: string[]; wait: string[]; skip: string[] };
const GO: Partial<Record<Lang, GoWords>> = {
  en: { go: ['start', 'ready', 'go', 'begin', 'next', 'continue', 'done'], wait: ['wait', 'stop', 'hold', 'pause', 'later'], skip: ['skip'] },
  ta: { go: ['தொடங்கு', 'தொடங்குங்க', 'ஆரம்பி', 'ரெடி', 'போ', 'அடுத்தது', 'start', 'ready'], wait: ['இரு', 'இருங்க', 'நில்லு', 'நிறுத்து', 'வெயிட்', 'wait'], skip: ['வேண்டாம்', 'தவிர்', 'ஸ்கிப்', 'skip'] },
  hi: { go: ['शुरू', 'शुरु', 'तैयार', 'चलो', 'आगे', 'रेडी', 'start', 'ready'], wait: ['रुको', 'रुकिए', 'रुकें', 'ठहरो', 'वेट', 'wait'], skip: ['छोड़ो', 'छोड़ें', 'छोड़िए', 'स्किप', 'skip'] },
  kn: { go: ['ಶುರು', 'ಪ್ರಾರಂಭ', 'ರೆಡಿ', 'ಮುಂದೆ', 'start', 'ready'], wait: ['ನಿಲ್ಲಿ', 'ನಿಲ್ಲು', 'ತಡಿ', 'ಇರಿ', 'ವೇಟ್', 'wait'], skip: ['ಬಿಡಿ', 'ಬೇಡ', 'ಸ್ಕಿಪ್', 'skip'] },
};

/** "start" → go, "wait" → wait, "skip" → skip; yes counts as go, no as wait. Two kinds in one phrase → null. */
export function parseGo(text: string, lang: Lang): 'go' | 'wait' | 'skip' | null {
  const t = norm(text);
  if (!t) return null;
  const toks = t.split(' ');
  const g = [GO[lang], GO.en].filter((x): x is GoWords => !!x);
  const yn = parseYesNo(text, lang);
  const any = (k: keyof GoWords) => toks.some((w) => g.some((x) => hit(w, x[k])));
  const found = (['go', 'wait', 'skip'] as const).filter((k) => (k === 'go' && yn === 'yes') || (k === 'wait' && yn === 'no') || any(k));
  return found.length === 1 ? found[0] : null;
}

/** Words of a phrase, lower-cased, punctuation dropped (any script). */
export function echoWords(t: string): string[] {
  return t.toLowerCase().replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ').split(/\s+/).filter(Boolean);
}
/** Heard while the question plays: more than 3 words, or every word is one of the question's own, is the echo. */
export function isEcho(heard: string, qWords: Set<string>): boolean {
  const w = echoWords(heard);
  return w.length === 0 || w.length > 3 || w.every((x) => qWords.has(x));
}

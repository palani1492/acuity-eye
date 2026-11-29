/**
 * Spoken letter names -> Sloan letter (PREVIEW letters chart). Exact-word tables, not sound keys: letter names are
 * one to three sounds long and the sound key would merge k/g/c, t/d and z/j.
 *
 * Indian speakers say "see", "dee", "aitch" or "edge", "kay", "en", "oh" or "zero", "aar", "ess", "vee", "zed" or
 * "zee". Recognisers return them as the Latin letter ("C"), as an English word, or in the language's own script
 * ("सी", "சி", "ಸಿ"). Rules: a "can't see" phrase first (it contains "see"), then exactly one distinct letter
 * per utterance; "no, K" after an earlier answer is a correction; two different letters are unclear, never scored.
 */
import { parseAnswer } from './answers';
import { SLOAN } from './optotypes';
import type { Lang } from './langs';

export type Letter = (typeof SLOAN)[number];

const EN: Record<Letter, string[]> = {
  C: ['c', 'see', 'sea', 'si', 'cee', 'ci'],
  D: ['d', 'dee', 'di', 'de'],
  H: ['h', 'aitch', 'haitch', 'edge', 'ech', 'eich', 'etch'],
  K: ['k', 'kay', 'okay', 'kei', 'ke'],
  N: ['n', 'en'],
  O: ['o', 'oh', 'owe', 'zero', '0'],
  R: ['r', 'are', 'ar', 'aar'],
  S: ['s', 'ess', 'es'],
  V: ['v', 'vee', 'wee', 'vi'],
  Z: ['z', 'zed', 'zee', 'zad', 'ze', 'jed'],
};

const NATIVE: Partial<Record<Lang, Record<Letter, string[]>>> = {
  hi: {
    C: ['सी', 'सि', 'सीई'],
    D: ['डी', 'डि', 'दी'],
    H: ['एच', 'ऐच', 'एइच', 'हेच'],
    K: ['के', 'केय', 'कै'],
    N: ['एन', 'ऐन'],
    O: ['ओ', 'ऑ', 'ज़ीरो', 'जीरो', 'शून्य'],
    R: ['आर', 'अर'],
    S: ['एस', 'ऐस'],
    V: ['वी', 'वि'],
    Z: ['ज़ेड', 'जेड', 'ज़ैड', 'ज़ी', 'ज़ेद'],
  },
  ta: {
    C: ['சி', 'சீ', 'ஸி', 'ஸீ'],
    D: ['டி', 'டீ'],
    H: ['எச்', 'ஏச்', 'ஹெச்', 'எய்ச்', 'ஏய்ச்'],
    K: ['கே', 'கெ', 'கேய்'],
    N: ['என்', 'எண்'],
    O: ['ஓ', 'ஒ', 'ஜீரோ', 'சீரோ', 'பூஜ்யம்'],
    R: ['ஆர்', 'அர்', 'ஆர'],
    S: ['எஸ்', 'எஸ'],
    V: ['வி', 'வீ'],
    Z: ['செட்', 'ஜெட்', 'ஸெட்', 'ஜெட', 'ஜீ', 'ஜி'],
  },
  kn: {
    C: ['ಸಿ', 'ಸೀ', 'ಸಿಇ'],
    D: ['ಡಿ', 'ಡೀ'],
    H: ['ಎಚ್', 'ಹೆಚ್', 'ಏಚ್', 'ಎಚ'],
    K: ['ಕೆ', 'ಕೇ'],
    N: ['ಎನ್', 'ಎನ'],
    O: ['ಓ', 'ಒ', 'ಜೀರೋ', 'ಸೊನ್ನೆ'],
    R: ['ಆರ್', 'ಅರ್', 'ಆರ'],
    S: ['ಎಸ್', 'ಎಸ'],
    V: ['ವಿ', 'ವೀ'],
    Z: ['ಜೆಡ್', 'ಝೆಡ್', 'ಜೆಡ', 'ಝೀ', 'ಜೀ'],
  },
  te: {
    C: ['సి', 'సీ'],
    D: ['డి', 'డీ'],
    H: ['ఎచ్', 'హెచ్', 'ఏచ్'],
    K: ['కె', 'కే'],
    N: ['ఎన్'],
    O: ['ఓ', 'ఒ', 'జీరో'],
    R: ['ఆర్', 'అర్'],
    S: ['ఎస్'],
    V: ['వి', 'వీ'],
    Z: ['జెడ్', 'జడ్', 'జీ'],
  },
};

const WEAK = new Set(['okay', 'oh', 'are', 'owe']);

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFC')
    .replace(/[​‌‍]/g, '')
    .replace(/[’`]/g, "'")
    // "C." "D," "B-C": punctuation and hyphens only separate; a dot after one letter is the speller's pause
    .replace(/[.,!?।॥;:"()\-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Words that mean "I was wrong" before a letter. Latin words are shared by all languages (people mix English in). */
const NO: Record<string, string[]> = {
  en: ['no', 'not', 'sorry', 'wait', 'nope', 'wrong', 'actually'],
  ta: ['இல்ல', 'இல்லை', 'இல்லே', 'சாரி', 'illa', 'illai'],
  hi: ['नहीं', 'नही', 'ना', 'सॉरी', 'nahi', 'nahin'],
  kn: ['ಇಲ್ಲ', 'ಅಲ್ಲ', 'ಸಾರಿ', 'illa', 'alla'],
  te: ['కాదు', 'లేదు', 'సారీ', 'kaadu', 'ledu'],
};

/** Aliases a language accepts: its own script plus the English ones. */
export function letterWords(lang: Lang): Map<string, Letter> {
  const m = new Map<string, Letter>();
  for (const table of [EN, NATIVE[lang]]) {
    if (!table) continue;
    for (const L of SLOAN) for (const w of table[L]) m.set(norm(w), L);
  }
  return m;
}

/** Every alias with its letter, across languages (used by the table tests). */
export function allAliases(): { lang: Lang | 'en'; word: string; letter: Letter }[] {
  const out: { lang: Lang | 'en'; word: string; letter: Letter }[] = [];
  for (const L of SLOAN) for (const w of EN[L]) out.push({ lang: 'en', word: norm(w), letter: L });
  for (const [lang, t] of Object.entries(NATIVE) as [Lang, Record<Letter, string[]>][]) for (const L of SLOAN) for (const w of t[L]) out.push({ lang, word: norm(w), letter: L });
  return out;
}

export const noWords = (lang: Lang): Set<string> => new Set([...(NO.en ?? []), ...(NO[lang] ?? [])].map(norm));

export type ParsedLetter = { kind: 'answer'; answer: Letter | 'cantsee'; correction: boolean } | { kind: 'unclear' };

export function parseLetter(text: string, lang: Lang): ParsedLetter {
  // "can't see" first: it contains the word "see", which is also the letter C.
  const cs = parseAnswer(text, lang);
  if (cs.kind === 'answer' && cs.answer === 'cantsee') return { kind: 'answer', answer: 'cantsee', correction: false };
  const t = norm(text);
  if (!t) return { kind: 'unclear' };
  const words = letterWords(lang);
  const no = noWords(lang);
  const toks = t.split(' ');
  const found: { i: number; l: Letter }[] = [];
  toks.forEach((w, i) => {
    const l = words.get(w);
    if (l) found.push({ i, l });
  });
  if (!found.length) return { kind: 'unclear' };
  // Filler and verb uses: "okay, D", "oh, it's D", "I see D", "I can see D": a weak alias gives way to a clear letter.
  const weak = (f: { i: number }) => WEAK.has(toks[f.i]) || (toks[f.i] === 'see' && ['i', 'can', 'we', 'you'].includes(toks[f.i - 1] ?? ''));
  if (found.some((f) => !weak(f))) found.splice(0, found.length, ...found.filter((f) => !weak(f)));
  const last = found[found.length - 1];
  const noBefore = toks.slice(0, last.i).some((w) => no.has(w));
  if (noBefore) return { kind: 'answer', answer: last.l, correction: found.length === 1 };
  if (new Set(found.map((f) => f.l)).size === 1) return { kind: 'answer', answer: last.l, correction: false };
  return { kind: 'unclear' };
}

/** Recogniser alternatives in order; first clear one wins (same contract as parseAlternatives). */
export function parseLetterAlternatives(alts: string[], lang: Lang): ParsedLetter {
  for (const a of alts) {
    const p = parseLetter(a, lang);
    if (p.kind === 'answer') return p;
  }
  return { kind: 'unclear' };
}

/** Same shape as parseDirection in voice-input.ts. */
export function parseLetterVoice(alts: string[], lang: Lang): { answer: Letter | 'cantsee'; correction: boolean } | null {
  const p = parseLetterAlternatives(alts, lang);
  return p.kind === 'answer' ? { answer: p.answer, correction: p.correction } : null;
}

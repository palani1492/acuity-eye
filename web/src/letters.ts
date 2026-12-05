/**
 * Spoken letter names -> Sloan letter (PREVIEW letters chart). Exact-word tables, not sound keys: letter names are
 * one to three sounds long and the sound key would merge k/g/c, t/d and z/j.
 *
 * Indian speakers say "see", "dee", "aitch" or "edge", "kay", "en", "oh" or "zero", "aar", "ess", "vee", "zed" or
 * "zee". Recognisers return them as the Latin letter ("C"), as an English word, or in the language's own script
 * ("सी", "சி", "ಸಿ"). Rules: a "can't see" phrase first (it contains "see"), then the last letter heard
 * ("no, K" after an earlier answer is a correction). Speech is never re-asked for a near miss: anything left over is mapped to the
 * nearest letter by sound; only silence, noise or long unrelated talk is unclear.
 */
import { parseAnswer } from './answers';
import { soundKey } from './sound-key';
import { SLOAN } from './optotypes';
import type { Lang } from './langs';

export type Letter = (typeof SLOAN)[number];

const EN: Record<Letter, string[]> = {
  C: ['c', 'see', 'sea', 'si', 'cee', 'ci', 'ce', 'she', 'shi', 'sie', 'cea'],
  D: ['d', 'dee', 'di', 'de', 'dea', 'the', 'tea', 'ti', 'tee'],
  H: ['h', 'aitch', 'haitch', 'edge', 'ech', 'eich', 'etch', 'each', 'age', 'hedge', 'aich', 'ach', 'eitch', 'ayche'],
  K: ['k', 'kay', 'okay', 'ok', 'kei', 'ke', 'cay', 'que', 'key', 'kae', 'kaye', 'kai'],
  N: ['n', 'en', 'and', 'in', 'an', 'end', 'yen', 'inn', 'enn', 'ann'],
  O: ['o', 'oh', 'owe', 'zero', '0', 'all', 'ow', 'ooh'],
  R: ['r', 'are', 'ar', 'aar', 'our', 'err', 'hour', 'arr', 'aarr', 'ah'],
  S: ['s', 'ess', 'es', 'yes', 'is', 'as', 'ass', 'aes', 'ace', 'ez', 'eas'],
  V: ['v', 'vee', 'wee', 'vi', 'we', 'be', 'bee', 've', 'wi', 'vie', 'wie', 'vey'],
  Z: ['z', 'zed', 'zee', 'zad', 'ze', 'jed', 'said', 'set', 'jet', 'zet', 'zead', 'sed', 'zd'],
};

const NATIVE: Partial<Record<Lang, Record<Letter, string[]>>> = {
  hi: {
    C: ['सी', 'सि', 'सीई', 'सिई', 'सी॰', 'शी'],
    D: ['डी', 'डि', 'दी', 'डिई', 'दि', 'डीई'],
    H: ['एच', 'ऐच', 'एइच', 'हेच', 'ऍच', 'एइच्', 'एच्', 'हैच'],
    K: ['के', 'केय', 'कै', 'केई', 'काय', 'कै॰'],
    N: ['एन', 'ऐन', 'ऍन', 'एन्'],
    O: ['ओ', 'ऑ', 'ज़ीरो', 'जीरो', 'शून्य'],
    R: ['आर', 'अर', 'आरर', 'आर्', 'आऱ'],
    S: ['एस', 'ऐस', 'ऍस', 'एस्', 'यस', 'येस', 'ऐस्', 'ऍस्'],
    V: ['वी', 'वि', 'वीई', 'वि॰', 'वे'],
    Z: ['ज़ेड', 'जेड', 'ज़ैड', 'ज़ी', 'ज़ेद', 'झेड', 'ज़ेड्', 'जेड्', 'ज़ेड॰', 'ज़ैड्'],
  },
  ta: {
    C: ['சி', 'சீ', 'ஸி', 'ஸீ', 'சீ', 'ஸீ', 'சிஈ'],
    D: ['டி', 'டீ'],
    H: ['எச்', 'ஏச்', 'ஹெச்', 'எய்ச்', 'ஏய்ச்', 'எட்ச்', 'எச', 'ஏட்ச்', 'எய்ட்ச்'],
    K: ['கே', 'கெ', 'கேய்', 'கெய்'],
    N: ['என்', 'எண்', 'எனன்', 'என'],
    O: ['ஓ', 'ஒ', 'ஜீரோ', 'சீரோ', 'பூஜ்யம்'],
    R: ['ஆர்', 'அர்', 'ஆர', 'ஆரு', 'ஆர்ர்'],
    S: ['எஸ்', 'எஸ', 'யெஸ்', 'யெஸ', 'எசு', 'எஸ்ஸ்'],
    V: ['வி', 'வீ', 'வீஈ'],
    Z: ['செட்', 'ஜெட்', 'ஸெட்', 'ஜெட', 'ஜீ', 'ஜி', 'ஜேட்', 'சேட்', 'ஸெட', 'ஸெட்டு'],
  },
  kn: {
    C: ['ಸಿ', 'ಸೀ', 'ಸಿಇ', 'ಸೀಯ'],
    D: ['ಡಿ', 'ಡೀ'],
    H: ['ಎಚ್', 'ಹೆಚ್', 'ಏಚ್', 'ಎಚ', 'ಏಚ', 'ಹೆಚ'],
    K: ['ಕೆ', 'ಕೇ', 'ಕೇಯ್', 'ಕೆಯ್'],
    N: ['ಎನ್', 'ಎನ', 'ಎನ್ನ್'],
    O: ['ಓ', 'ಒ', 'ಜೀರೋ', 'ಸೊನ್ನೆ'],
    R: ['ಆರ್', 'ಅರ್', 'ಆರ', 'ಆರು', 'ಆರ್ರ್'],
    S: ['ಎಸ್', 'ಎಸ', 'ಯೆಸ್', 'ಎಸ್ಸ್'],
    V: ['ವಿ', 'ವೀ'],
    Z: ['ಜೆಡ್', 'ಝೆಡ್', 'ಜೆಡ', 'ಝೀ', 'ಜೀ', 'ಜೇಡ್', 'ಜೆಡ್ಡ್'],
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

/**
 * Closed set: the chart only has ten letters, so every OTHER letter name a recogniser can return is a mishearing of
 * one of them, never a new answer. Each maps to the nearest Sloan letter by sound as Indian speakers say it, and the
 * wrong guess costs one trial, where "unclear" costs a re-ask on every pass. Reasons:
 *   B, P, W -> V   Indian English merges b/v/w ("vee" is heard as "B"; Tamil has no b/p split, "பி" is both); all end in "ee"/"yu" with a labial.
 *   F       -> S   "eff" / "ess": same "e" + fricative frame; the fricative is the only difference and the one speakers blur.
 *   T       -> D   "tee" / "dee": voicing is not kept (Tamil "டி" is both); "tea"/"tee" were already D.
 *   G, J    -> Z   "jee" / "jay" vs "zed": Indian speakers say Z as "jed" (already in the Z table), so the affricate onset matches Z; K "kay" is only a vowel match.
 *   M, L    -> N   "em" / "el" / "en": nasal and liquid swaps (n/l, m/n) are routine in Indian English, same "e" + consonant frame.
 *   Q       -> K   "kyu" / "cue" starts with the K sound.
 *   X       -> S   "eks" ends in the S sound and has the same "e" frame as "ess" ("ex" is already weak: it is also a word).
 * Left unclear on purpose (no confident nearest letter, so re-ask): A "ay", E "ee", I "eye", U "you", Y "why".
 * They are bare vowels or common words, and the sound sits equally near several Sloan letters (A: K "kay" / H "aitch"; E: C, D, V, Z all end in "ee").
 */
const CLOSED: Record<string, Letter> = {
  b: 'V', p: 'V', w: 'V', pee: 'V', pea: 'V', dabalyu: 'V', dabliu: 'V',
  f: 'S', eff: 'S', ef: 'S',
  t: 'D',
  g: 'Z', j: 'Z', gee: 'Z', jee: 'Z', jay: 'Z', jai: 'Z', jey: 'Z',
  m: 'N', em: 'N', l: 'N', el: 'N', ell: 'N',
  q: 'K', cue: 'K', queue: 'K', kyu: 'K', kew: 'K',
  x: 'S', ex: 'S', eks: 'S', ecks: 'S',
  // native script letter names for the same letters (ta, hi, kn, te)
  'பி': 'V', 'பீ': 'V', 'டபிள்யூ': 'V', 'டபிள்யு': 'V', 'எஃப்': 'S', 'எப்': 'S', 'ஜி': 'Z', 'ஜே': 'Z', 'ஜீ': 'Z', 'எம்': 'N', 'எல்': 'N',
  'கியூ': 'K', 'க்யூ': 'K', 'எக்ஸ்': 'S', 'டி': 'D', 'டீ': 'D',
  'बी': 'V', 'पी': 'V', 'डब्ल्यू': 'V', 'डबल्यू': 'V', 'डबल्यु': 'V', 'एफ': 'S', 'जी': 'Z', 'जे': 'Z', 'एम': 'N', 'एल': 'N', 'क्यू': 'K', 'क्यु': 'K', 'एक्स': 'S', 'टी': 'D',
  'ಬಿ': 'V', 'ಬೀ': 'V', 'ಪಿ': 'V', 'ಪೀ': 'V', 'ಡಬ್ಲ್ಯೂ': 'V', 'ಎಫ್': 'S', 'ಜಿ': 'Z', 'ಜೆ': 'Z', 'ಜೇ': 'Z', 'ಎಂ': 'N', 'ಎಲ್': 'N', 'ಕ್ಯೂ': 'K', 'ಎಕ್ಸ್': 'S', 'ಟಿ': 'D', 'ಟೀ': 'D',
  'బి': 'V', 'పి': 'V', 'ఎఫ్': 'S', 'జి': 'Z', 'జె': 'Z', 'ఎం': 'N', 'ఎల్': 'N', 'క్యూ': 'K', 'ఎక్స్': 'S', 'టి': 'D',
};

/**
 * Aliases that are also everyday words ("is", "the", "and", "yes", "key"). They only decide when no clearer letter
 * is in the utterance and the utterance is short (three words or fewer), so "what is the weather" stays unclear.
 */
const WEAK = new Set([
  'okay', 'ok', 'oh', 'are', 'owe', 'the', 'is', 'as', 'an', 'and', 'in', 'all', 'our', 'hour', 'be', 'bee', 'we', 'she', 'said', 'set', 'key', 'tea',
  'pea', 'cue', 'queue', 'ex', 'yes', 'inn', 'end', 'age', 'each', 'ah', 'ow', 'ooh', 'ass', 'ace', 'yen', 'que', 'cay', 'err',
  'यस', 'येस', 'யெஸ்', 'யெஸ', 'ಯೆಸ್',
]);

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

/** Every alias, all scripts: recognisers mix scripts (Devanagari under an English setting), and scripts never collide. */
export function letterWords(_lang?: Lang): Map<string, Letter> {
  const m = new Map<string, Letter>();
  for (const table of [EN, ...Object.values(NATIVE)]) {
    if (!table) continue;
    for (const L of SLOAN) for (const w of table[L]) m.set(norm(w), L);
  }
  for (const [w, L] of Object.entries(CLOSED)) m.set(norm(w), L);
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

/** Latin spelling squeezed to a rough sound, for the nearest-letter fallback (c/k/q, w/v, doubled letters merge). */
function sound(w: string): string {
  return w
    .replace(/ph/g, 'f')
    .replace(/ck|q/g, 'k')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/w/g, 'v')
    .replace(/y/g, 'i')
    .replace(/(.)\1+/g, '$1')
    .replace(/(?!^)h/g, '');
}

function lev(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

let fuzzyTable: { key: string; l: Letter }[] | null = null;
let nativeKeys: Map<string, Letter> | null = null;

/** Nearest letter by sound for a word no alias matched, or null when nothing is close. */
function nearest(tok: string): Letter | null {
  if (/^[a-z]+$/.test(tok)) {
    if (tok.length < 3) return null;
    fuzzyTable ??= SLOAN.flatMap((l) => EN[l].filter((w) => sound(w).length >= 2).map((w) => ({ key: sound(w), l })));
    const k = sound(tok);
    const max = k.length >= 6 ? 2 : 1;
    let best: { d: number; l: Letter } | null = null;
    for (const f of fuzzyTable) {
      const d = lev(k, f.key);
      if (d <= max && Math.abs(k.length - f.key.length) <= max && (!best || d < best.d)) best = { d, l: f.l };
    }
    return best?.l ?? null;
  }
  if (/[a-z0-9]/.test(tok)) return null;
  if (!nativeKeys) {
    nativeKeys = new Map();
    for (const t of Object.values(NATIVE) as Record<Letter, string[]>[]) for (const l of SLOAN) for (const w of t[l]) if (soundKey(w).length >= 2 && !nativeKeys.has(soundKey(w))) nativeKeys.set(soundKey(w), l);
  }
  return nativeKeys.get(soundKey(tok)) ?? null;
}

/** Longest utterance (in words) that may be answered by a weak alias or by sound alone. */
const SHORT = 3;

export function parseLetter(text: string, lang: Lang, fuzzy = true): ParsedLetter {
  // "can't see" first: it contains the word "see", which is also the letter C.
  const cs = parseAnswer(text, lang);
  if (cs.kind === 'answer' && cs.answer === 'cantsee') return { kind: 'answer', answer: 'cantsee', correction: false };
  const t = norm(text);
  if (!t) return { kind: 'unclear' };
  const words = letterWords(lang);
  const no = noWords(lang);
  const toks = t.split(' ');
  let found: { i: number; l: Letter }[] = [];
  toks.forEach((w, i) => {
    const l = words.get(w);
    if (l) found.push({ i, l });
  });
  if (!found.length && fuzzy && toks.length <= SHORT)
    toks.forEach((w, i) => {
      const l = nearest(w);
      if (l) found.push({ i, l });
    });
  if (!found.length) return { kind: 'unclear' };
  // Filler and verb uses: "okay, D", "oh, it's D", "I see D", "I can see D": a weak alias gives way to a clear letter.
  const weak = (f: { i: number }) => WEAK.has(toks[f.i]) || (toks[f.i] === 'see' && ['i', 'can', 'we', 'you'].includes(toks[f.i - 1] ?? ''));
  if (found.some((f) => !weak(f))) found = found.filter((f) => !weak(f));
  else if (toks.length > SHORT) return { kind: 'unclear' };
  // Never re-ask because two letters came out: the last one wins ("C, no, D", "see dee"); a wrong letter is only a wrong answer.
  const last = found[found.length - 1];
  const noBefore = toks.slice(0, last.i).some((w) => no.has(w));
  if (noBefore) return { kind: 'answer', answer: last.l, correction: found.length === 1 };
  return { kind: 'answer', answer: last.l, correction: false };
}

/** Recogniser alternatives in order; first clear one wins (same contract as parseAlternatives). */
export function parseLetterAlternatives(alts: string[], lang: Lang): ParsedLetter {
  // Exact aliases in every alternative first, then the by-sound guess, so a clear "S" in the third alternative beats a guess on the first.
  for (const fuzzy of [false, true])
    for (const a of alts) {
      const p = parseLetter(a, lang, fuzzy);
      if (p.kind === 'answer') return p;
    }
  return { kind: 'unclear' };
}

/** Same shape as parseDirection in voice-input.ts. */
export function parseLetterVoice(alts: string[], lang: Lang): { answer: Letter | 'cantsee'; correction: boolean } | null {
  const p = parseLetterAlternatives(alts, lang);
  return p.kind === 'answer' ? { answer: p.answer, correction: p.correction } : null;
}

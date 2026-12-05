/**
 * Spoken answer → direction. Speech recognisers return near-misses and mixed language ("லெஃப்ட்" in Tamil,
 * "upar" in Latin script), so each token is compared by sound key (sound-key.ts) against a small per-language
 * table that also carries the English loanwords people use. Rules, in order:
 *   1. a "can't see" phrase → cantsee
 *   2. directions found: one distinct direction → that answer; a correction word before the last direction
 *      ("no, left", "இல்ல இடது") → that last direction, flagged as a correction of the previous answer
 *      when it is the only direction; "up no down" in one phrase just answers this E with "down"
 *   3. anything else (no direction, two different directions without a correction) → unclear, ask again.
 * A negation word after the last direction ("வலது இல்ல", "नीचे ना") or "not" right before it → unclear too.
 * "Unclear" is never scored as wrong.
 */
import { soundKey } from './sound-key';
import type { Answer, Dir } from './staircase';
import type { Lang } from './langs';

type Table = { dirs: Record<Dir, string[]>; cantsee: string[]; no: string[] };

const EN: Table = {
  dirs: {
    up: ['up', 'upward', 'upwards', 'top', 'above', 'upper', 'app', 'op'],
    down: ['down', 'downward', 'downwards', 'bottom', 'below', 'dawn', 'town', 'dun'],
    left: ['left', 'lef', 'lift', 'loft', 'lest'],
    right: ['right', 'write', 'rite', 'ride', 'wright', 'light'],
  },
  cantsee: ["can't see", 'cant see', 'cannot see', "don't know", 'dont know', 'not sure', 'nothing', 'no idea', 'pass', 'not clear', 'blurry', 'kansi', 'kandsi', 'cansee'],
  no: ['no', 'not', 'sorry', 'wait', 'nope', 'wrong', 'actually'],
};

export const TABLES: Partial<Record<Lang, Table>> = {
  en: EN,
  ta: {
    dirs: {
      up: ['மேலே', 'மேல', 'மேல்', 'மேலா', 'அப்', 'mele', 'mela'],
      down: ['கீழே', 'கீழ', 'கீழ்', 'கீழா', 'டவுன்', 'keele', 'keezha'],
      left: ['இடது', 'இடப்பக்கம்', 'இடதுபக்கம்', 'லெஃப்ட்', 'லெப்ட்', 'idathu', 'idadhu'],
      right: ['வலது', 'வலப்பக்கம்', 'வலதுபக்கம்', 'ரைட்', 'valathu', 'valadhu'],
    },
    cantsee: ['தெரியல', 'தெரியலை', 'தெரியவில்லை', 'தெரியாது', 'தெரில', 'ஒன்னும் தெரியல', 'theriyala', 'theriyalai'],
    no: ['இல்ல', 'இல்லை', 'இல்லே', 'சாரி', 'illa', 'illai'],
  },
  hi: {
    dirs: {
      up: ['ऊपर', 'उपर', 'अप', 'upar', 'oopar'],
      down: ['नीचे', 'निचे', 'डाउन', 'neeche', 'niche'],
      left: ['बाएं', 'बाएँ', 'बायें', 'बाये', 'बाईं', 'लेफ्ट', 'baayen', 'baaye', 'baen'],
      right: ['दाएं', 'दाएँ', 'दायें', 'दाये', 'दाईं', 'राइट', 'daayen', 'daaye', 'daen'],
    },
    cantsee: ['नहीं दिख', 'दिख नहीं', 'नहीं दिखता', 'नहीं दिखाई', 'दिखाई नहीं', 'पता नहीं', 'मालूम नहीं', 'nahi dikh', 'dikh nahi', 'pata nahi'],
    no: ['नहीं', 'नही', 'ना', 'सॉरी', 'nahi', 'nahin'],
  },
  kn: {
    dirs: {
      up: ['ಮೇಲೆ', 'ಮೇಲಕ್ಕೆ', 'ಅಪ್', 'mele'],
      down: ['ಕೆಳಗೆ', 'ಕೆಳಕ್ಕೆ', 'ಡೌನ್', 'kelage'],
      left: ['ಎಡ', 'ಎಡಕ್ಕೆ', 'ಎಡಗಡೆ', 'ಲೆಫ್ಟ್', 'eda', 'edakke'],
      right: ['ಬಲ', 'ಬಲಕ್ಕೆ', 'ಬಲಗಡೆ', 'ರೈಟ್', 'bala', 'balakke'],
    },
    cantsee: ['ಕಾಣಿಸುತ್ತಿಲ್ಲ', 'ಕಾಣಿಸ್ತಿಲ್ಲ', 'ಕಾಣ್ತಿಲ್ಲ', 'ಕಾಣಲ್ಲ', 'ಗೊತ್ತಿಲ್ಲ', 'kaanistilla', 'gottilla'],
    no: ['ಇಲ್ಲ', 'ಅಲ್ಲ', 'ಸಾರಿ', 'illa', 'alla'],
  },
  te: {
    dirs: {
      up: ['పైకి', 'పైన', 'పై', 'అప్', 'paiki', 'paina'],
      down: ['కిందకి', 'కింద', 'క్రిందకి', 'డౌన్', 'kindaki', 'kinda'],
      left: ['ఎడమ', 'ఎడమవైపు', 'లెఫ్ట్', 'edama'],
      right: ['కుడి', 'కుడివైపు', 'రైట్', 'kudi'],
    },
    cantsee: ['కనిపించడం లేదు', 'కనిపించట్లేదు', 'కనపడట్లేదు', 'కనబడటం లేదు', 'తెలియదు', 'kanipinchatledu', 'teliyadu'],
    no: ['కాదు', 'లేదు', 'సారీ', 'kaadu', 'ledu'],
  },
};

export type Parsed = { kind: 'answer'; answer: Answer; correction: boolean } | { kind: 'unclear' };

const EN_NEGATORS = new Set(['not', "isn't", 'isnt', "aint", "ain't", 'never']);
const WHOLE_CANTSEE = new Set(['can see', 'kan see', 'can si']);

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFC')
    .replace(/[’`]/g, "'")
    .replace(/[.,!?।॥;:"()\-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

interface Compiled {
  dirKeys: Map<string, Dir>;
  dirWords: Map<string, Dir>;
  noKeys: Set<string>;
  noWords: Set<string>;
  cantsee: string[];
  cantseeKeys: Set<string>;
}
const cache = new Map<Lang, Compiled>();

function compile(lang: Lang): Compiled {
  const hit = cache.get(lang);
  if (hit) return hit;
  const tables = [TABLES[lang], EN].filter((t): t is Table => !!t);
  const c: Compiled = { dirKeys: new Map(), dirWords: new Map(), noKeys: new Set(), noWords: new Set(), cantsee: [], cantseeKeys: new Set() };
  for (const t of tables) {
    for (const d of Object.keys(t.dirs) as Dir[])
      for (const w of t.dirs[d]) {
        c.dirWords.set(norm(w), d);
        const k = soundKey(w);
        // Sound keys only for words long enough to be distinctive; very short ones ("up", "pai") need an exact hit.
        if (k.length >= 3 && !c.dirKeys.has(k)) c.dirKeys.set(k, d);
      }
    for (const w of t.no) {
      c.noWords.add(norm(w));
      c.noKeys.add(soundKey(w));
    }
    for (const w of t.cantsee) {
      c.cantsee.push(norm(w));
      if (!w.includes(' ') && soundKey(w).length >= 4) c.cantseeKeys.add(soundKey(w));
    }
  }
  cache.set(lang, c);
  return c;
}

function dirOf(tok: string, c: Compiled): Dir | null {
  return c.dirWords.get(tok) ?? c.dirKeys.get(soundKey(tok)) ?? null;
}

const NEAR: [string, Dir][] = [['left', 'left'], ['right', 'right'], ['down', 'down'], ['upward', 'up'], ['bottom', 'down']];
function nearDir(tok: string): Dir | null {
  if (!/^[a-z]{4,}$/.test(tok)) return null;
  const hits = new Set<Dir>();
  for (const [w, d] of NEAR) {
    // one substituted, dropped or added letter
    let diff = Math.abs(w.length - tok.length) <= 1;
    if (diff) {
      let i = 0;
      while (i < w.length && i < tok.length && w[i] === tok[i]) i++;
      const sub = w.slice(i + 1) === tok.slice(i + 1);
      const ins = w.slice(i) === tok.slice(i + 1);
      const del = w.slice(i + 1) === tok.slice(i);
      diff = sub || ins || del;
    }
    if (diff) hits.add(d);
  }
  return hits.size === 1 ? [...hits][0] : null;
}

export function parseAnswer(text: string, lang: Lang): Parsed {
  const c = compile(lang);
  const t = norm(text);
  if (!t) return { kind: 'unclear' };
  const padded = ` ${t} `;
  // Indian English often drops the t: Sarvam hears "can't see" as "Can see." (real speaker, 30 Nov). Only the whole
  // reply counts, so "I can see it, up" still reads as up. A wrong can't-see only lowers a score; never a false pass.
  if (WHOLE_CANTSEE.has(t)) return { kind: 'answer', answer: 'cantsee', correction: false };
  if (c.cantsee.some((p) => padded.includes(` ${p} `) || (p.includes(' ') && t.includes(p)))) return { kind: 'answer', answer: 'cantsee', correction: false };
  const toks = t.split(' ');
  if (toks.some((w) => c.cantseeKeys.has(soundKey(w)))) return { kind: 'answer', answer: 'cantsee', correction: false };
  const found: { i: number; d: Dir }[] = [];
  toks.forEach((w, i) => {
    const d = dirOf(w, c);
    if (d) found.push({ i, d });
  });
  // Nothing matched: a one-word reply one letter off a Latin direction word ("laft", "righ") still answers; anything else is unclear.
  // Only a lone word: in a sentence "night", "fight", "bright" are just words, not "right".
  if (!found.length && toks.length === 1)
    toks.forEach((w, i) => {
      const d = nearDir(w);
      if (d) found.push({ i, d });
    });
  if (!found.length) return { kind: 'unclear' };
  const last = found[found.length - 1];
  const noBefore = toks.slice(0, last.i).some((w) => c.noWords.has(w) || c.noKeys.has(soundKey(w)));
  const distinct = new Set(found.map((f) => f.d));
  // Negation after the direction ("வலது இல்ல", "नीचे ना") or English "not" right before it ("not left") says what the E is
  // not, not what it is: ask again instead of scoring the named direction. "no, left" (a "no" before) still corrects.
  const isNo = (w: string) => c.noWords.has(w) || c.noKeys.has(soundKey(w));
  const noAfter = toks.slice(last.i + 1).some(isNo);
  const notBefore = last.i > 0 && EN_NEGATORS.has(toks[last.i - 1]);
  if (noAfter || notBefore) return { kind: 'unclear' };
  // "no, left" alone corrects the previous E; "up, no, down" in one breath is a change of mind about this E.
  if (noBefore) return { kind: 'answer', answer: last.d, correction: found.length === 1 };
  if (distinct.size === 1) return { kind: 'answer', answer: last.d, correction: false };
  return { kind: 'unclear' };
}

/** Try the recogniser's alternatives in order; first clear one wins. */
export function parseAlternatives(alts: string[], lang: Lang): Parsed {
  for (const a of alts) {
    const p = parseAnswer(a, lang);
    if (p.kind === 'answer') return p;
  }
  return { kind: 'unclear' };
}

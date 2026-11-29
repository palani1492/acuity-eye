/**
 * Red-green (duochrome) check. Letters of the same size sit on a red half and a green half; the person says which
 * side looks sharper. Red light focuses a little behind green in the eye, so a short-sighted eye
 * (focus falls in front of the retina) sees the red side more clearly, and a long-sighted or over-focusing eye
 * sees the green side more clearly. Done per eye, because the better eye hides the other. A hint only: it never changes the pass/refer verdict.
 */
import type { Lang } from './langs';

export type Duo = 'red' | 'green' | 'same';

/** Result-screen hint line for one answer (copy keys; text lives in copy.json). */
export const DUO_NOTE = { red: 'res.duoRed', green: 'res.duoGreen', same: 'res.duoSame' } as const;

const EN: Record<Duo, string[]> = {
  red: ['red', 'read', 'reed'],
  green: ['green', 'greene'],
  same: ['same', 'equal', 'both', 'no difference', 'the same', 'similar'],
};

const TABLES: Partial<Record<Lang, Record<Duo, string[]>>> = {
  ta: {
    red: ['சிவப்பு', 'சிகப்பு', 'சிவப்பில்', 'ரெட்'],
    green: ['பச்சை', 'பச்சையில்', 'க்ரீன்', 'கிரீன்'],
    same: ['ஒன்றுதான்', 'ஒண்ணுதான்', 'ஒன்னுதான்', 'ஒரே மாதிரி', 'சமம்', 'சேம்'],
  },
  hi: {
    red: ['लाल', 'रेड'],
    green: ['हरा', 'हरी', 'हरे', 'ग्रीन'],
    same: ['एक जैसा', 'एक जैसे', 'एक जैसी', 'एक समान', 'बराबर', 'सेम'],
  },
  kn: {
    red: ['ಕೆಂಪು', 'ರೆಡ್'],
    green: ['ಹಸಿರು', 'ಹಸಿರಿನ', 'ಗ್ರೀನ್'],
    same: ['ಒಂದೇ', 'ಸಮ', 'ಸೇಮ್', 'ಒಂದೇ ರೀತಿ'],
  },
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFC')
    .replace(/[.,!?।॥;:"()\-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const isLatin = (s: string) => /^[a-z' ]+$/.test(s);

/**
 * Spoken answer → red / green / same. Words are matched whole (Latin) or by prefix (Indic scripts, where
 * suffixes stick to the word: "சிவப்புதான்"). One distinct answer wins; two different ones or none = null (re-ask).
 */
export function parseDuo(text: string, lang: Lang): Duo | null {
  const t = norm(text);
  if (!t) return null;
  const padded = ` ${t} `;
  const toks = t.split(' ');
  const hits = new Set<Duo>();
  for (const table of [TABLES[lang], EN]) {
    if (!table) continue;
    for (const d of Object.keys(table) as Duo[])
      for (const raw of table[d]) {
        const w = norm(raw);
        if (w.includes(' ') ? padded.includes(` ${w} `) : toks.some((k) => k === w || (!isLatin(w) && w.length >= 3 && k.startsWith(w)))) hits.add(d);
      }
  }
  return hits.size === 1 ? [...hits][0] : null;
}

/** First clear answer among the recogniser's alternatives. */
export function parseDuoAlternatives(alts: string[], lang: Lang): Duo | null {
  for (const a of alts) {
    const d = parseDuo(a, lang);
    if (d) return d;
  }
  return null;
}

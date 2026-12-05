import { describe, it, expect } from 'vitest';
import { parseLetter, parseLetterAlternatives } from '../web/src/letters';
import type { Lang } from '../web/src/langs';

const ans = (t: string, l: Lang = 'en') => {
  const p = parseLetter(t, l);
  return p.kind === 'answer' ? p.answer : 'unclear';
};
const LANGS: Lang[] = ['en', 'ta', 'hi', 'kn'];

describe('letters are a closed set: non-Sloan letter names map to the nearest Sloan letter', () => {
  it('B in every spelling and language is V', () => {
    for (const l of LANGS) for (const t of ['B', 'b', 'B.', 'Bee!', 'bee', 'be', 'பி', 'बी', 'ಬಿ']) expect(ans(t, l), `${l}:${t}`).toBe('V');
  });

  const table: [string, string[]][] = [
    ['V', ['B', 'P', 'W', 'pee', 'பி', 'பீ', 'बी', 'पी', 'ಬಿ', 'ಪಿ', 'டபிள்யூ', 'डब्ल्यू', 'ಡಬ್ಲ್ಯೂ']],
    ['S', ['F', 'eff', 'X', 'eks', 'எஃப்', 'எக்ஸ்', 'एफ', 'एक्स', 'ಎಫ್', 'ಎಕ್ಸ್']],
    ['D', ['T', 'tee', 'டி', 'टी', 'ಟಿ']],
    ['Z', ['G', 'J', 'jee', 'jay', 'ஜி', 'ஜே', 'जी', 'जे', 'ಜಿ', 'ಜೆ']],
    ['N', ['M', 'L', 'em', 'el', 'எம்', 'எல்', 'एम', 'एल', 'ಎಂ', 'ಎಲ್']],
    ['K', ['Q', 'cue', 'kyu', 'கியூ', 'क्यू', 'ಕ್ಯೂ']],
  ];
  for (const [letter, words] of table)
    it(`maps to ${letter}`, () => {
      for (const l of LANGS) for (const w of words) expect(ans(w, l), `${l}:${w}`).toBe(letter);
    });

  it('copes with case and punctuation', () => {
    for (const [t, L] of [['b', 'V'], ['B.', 'V'], ['G!', 'Z'], ['"m"', 'N'], ['Q,', 'K'], ['F?', 'S'], ['t.', 'D']] as const) expect(ans(t), t).toBe(L);
  });

  it('keeps rule order: cannot-see first, last letter wins, no-correction', () => {
    expect(ans("I can't see")).toBe('cantsee');
    expect(ans('B, F')).toBe('S');
    expect(parseLetter('no, B', 'en')).toEqual({ kind: 'answer', answer: 'V', correction: true });
    expect(parseLetter('no, பி', 'ta')).toEqual({ kind: 'answer', answer: 'V', correction: true });
  });

  it('bare vowels A, E, I, U, Y stay unclear (no confident nearest letter)', () => {
    for (const t of ['A', 'E', 'I', 'U', 'Y']) expect(ans(t), t).toBe('unclear');
  });

  it('existing aliases still parse', () => {
    for (const [t, L] of [['C', 'C'], ['dee', 'D'], ['aitch', 'H'], ['kay', 'K'], ['en', 'N'], ['oh', 'O'], ['are', 'R'], ['ess', 'S'], ['vee', 'V'], ['zed', 'Z'], ['வி', 'V'], ['ಕೆ', 'K'], ['सी', 'C'], ['ஆர்', 'R']] as const) expect(ans(t, 'en'), t).toBe(L);
    expect(parseLetterAlternatives(['banana', 'B'], 'en')).toEqual({ kind: 'answer', answer: 'V', correction: false });
    for (const t of ['', 'banana', 'what is the weather today']) expect(ans(t)).toBe('unclear');
  });
});

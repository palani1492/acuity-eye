import { describe, it, expect } from 'vitest';
import { parseLetter, parseLetterAlternatives, allAliases, noWords } from '../web/src/letters';
import { TABLES } from '../web/src/answers';
import type { Lang } from '../web/src/langs';

const ans = (t: string, l: Lang = 'en') => {
  const p = parseLetter(t, l);
  return p.kind === 'answer' ? `${p.answer}${p.correction ? '!' : ''}` : 'unclear';
};

describe('spoken letters, English as Indian speakers say it', () => {
  const cases: [string, string][] = [
    ['see', 'C'], ['C.', 'C'], ['sea', 'C'], ['si', 'C'],
    ['dee', 'D'], ['D', 'D'],
    ['aitch', 'H'], ['edge', 'H'], ['H', 'H'],
    ['kay', 'K'], ['K', 'K'],
    ['en', 'N'], ['N', 'N'],
    ['oh', 'O'], ['zero', 'O'], ['0', 'O'], ['O', 'O'],
    ['aar', 'R'], ['are', 'R'], ['R', 'R'],
    ['ess', 'S'], ['S', 'S'],
    ['vee', 'V'], ['V', 'V'],
    ['zed', 'Z'], ['zee', 'Z'], ['Z', 'Z'],
    ['the letter see', 'C'], ["it's K", 'K'], ['I see D', 'D'], ['I can see H', 'H'], ['okay D', 'D'], ['oh it is N', 'N'],
  ];
  for (const [said, letter] of cases) it(`"${said}" is ${letter}`, () => expect(ans(said)).toBe(letter));

  it("can't see wins over the word see", () => {
    for (const t of ["can't see", 'I cannot see', 'cant see it', "don't know"]) expect(ans(t)).toBe('cantsee');
  });
  it('"no, K" corrects the last answer; two different letters, or nothing, is unclear', () => {
    expect(ans('no K')).toBe('K!');
    expect(ans('sorry, dee')).toBe('D!');
    expect(ans('see dee')).toBe('unclear');
    expect(ans('hello there')).toBe('unclear');
    expect(ans('')).toBe('unclear');
    expect(ans('see see')).toBe('C');
  });
  it('first clear alternative wins', () => {
    const p = parseLetterAlternatives(['banana', 'vee'], 'en');
    expect(p.kind === 'answer' && p.answer).toBe('V');
  });
});

describe('native-script letter names', () => {
  const cases: [Lang, string, string][] = [
    ['hi', 'सी', 'C'], ['hi', 'डी', 'D'], ['hi', 'एच', 'H'], ['hi', 'के', 'K'], ['hi', 'एन', 'N'], ['hi', 'ओ', 'O'], ['hi', 'आर', 'R'], ['hi', 'एस', 'S'], ['hi', 'वी', 'V'], ['hi', 'ज़ेड', 'Z'], ['hi', 'जेड', 'Z'],
    ['ta', 'சி', 'C'], ['ta', 'டி', 'D'], ['ta', 'எச்', 'H'], ['ta', 'கே', 'K'], ['ta', 'என்', 'N'], ['ta', 'ஓ', 'O'], ['ta', 'ஆர்', 'R'], ['ta', 'எஸ்', 'S'], ['ta', 'வி', 'V'], ['ta', 'ஜெட்', 'Z'],
    ['kn', 'ಸಿ', 'C'], ['kn', 'ಡಿ', 'D'], ['kn', 'ಎಚ್', 'H'], ['kn', 'ಕೆ', 'K'], ['kn', 'ಎನ್', 'N'], ['kn', 'ಓ', 'O'], ['kn', 'ಆರ್', 'R'], ['kn', 'ಎಸ್', 'S'], ['kn', 'ವಿ', 'V'], ['kn', 'ಜೆಡ್', 'Z'],
    ['te', 'సి', 'C'], ['te', 'జెడ్', 'Z'],
    ['hi', 'अक्षर सी', 'C'], ['ta', 'எழுத்து டி', 'D'],
  ];
  for (const [lang, said, letter] of cases) it(`${lang} "${said}" is ${letter}`, () => expect(ans(said, lang)).toBe(letter));
  it('English letter names still work in every language (people mix)', () => {
    for (const l of ['hi', 'ta', 'kn', 'te'] as Lang[]) expect(ans('kay', l)).toBe('K');
  });
  it('native "can\'t see" and "no" phrases work with letters', () => {
    expect(ans('தெரியல', 'ta')).toBe('cantsee');
    expect(ans('नहीं दिख रहा', 'hi')).toBe('cantsee');
    expect(ans('ಕಾಣ್ತಿಲ್ಲ', 'kn')).toBe('cantsee');
    expect(ans('இல்ல டி', 'ta')).toBe('D!');
    expect(ans('नहीं के', 'hi')).toBe('K!');
  });
});

describe('alias tables', () => {
  it('no alias belongs to two letters within a language', () => {
    const byLang = new Map<string, Map<string, string>>();
    for (const { lang, word, letter } of allAliases()) {
      const m = byLang.get(lang) ?? new Map<string, string>();
      byLang.set(lang, m);
      expect(m.get(word) ?? letter, `${lang} "${word}"`).toBe(letter);
      m.set(word, letter);
    }
  });
  it('no native alias collides with an English alias for a different letter', () => {
    const all = allAliases();
    const en = new Map(all.filter((a) => a.lang === 'en').map((a) => [a.word, a.letter]));
    for (const a of all.filter((x) => x.lang !== 'en')) if (en.has(a.word)) expect(en.get(a.word), `${a.lang} "${a.word}"`).toBe(a.letter);
  });
  it('no alias is a "no" word or a "can\'t see" word in its language', () => {
    for (const { lang, word } of allAliases()) {
      const l = lang as Lang;
      expect(noWords(l).has(word), `${lang} "${word}" is a no-word`).toBe(false);
      const cs = [...(TABLES[l]?.cantsee ?? []), ...(TABLES.en?.cantsee ?? [])];
      expect(cs.map((c) => c.toLowerCase()).includes(word), `${lang} "${word}" is a cantsee word`).toBe(false);
    }
  });
});

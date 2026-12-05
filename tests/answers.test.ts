import { describe, it, expect } from 'vitest';
import { parseAnswer, parseAlternatives, TABLES } from '../web/src/answers';
import { DIRS } from '../web/src/staircase';
import type { Lang } from '../web/src/langs';

const ans = (text: string, lang: Lang) => {
  const p = parseAnswer(text, lang);
  return p.kind === 'answer' ? (p.correction ? `fix:${p.answer}` : p.answer) : 'unclear';
};

describe('parseAnswer', () => {
  for (const lang of Object.keys(TABLES) as Lang[]) {
    it(`${lang}: every table word maps to its own direction`, () => {
      const t = TABLES[lang]!;
      for (const d of DIRS) for (const w of t.dirs[d]) expect(ans(w, lang), `${lang} ${w}`).toBe(d);
      for (const w of t.cantsee) expect(ans(w, lang), `${lang} ${w}`).toBe('cantsee');
    });
  }
  it('mixed language: English words work in every language', () => {
    expect(ans('left', 'ta')).toBe('left');
    expect(ans('Right.', 'hi')).toBe('right');
    expect(ans('upar', 'hi')).toBe('up');
  });
  it('near-miss spellings from the recogniser', () => {
    expect(ans('கீழ்ப்பக்கம்', 'ta')).not.toBe('up');
    expect(ans('இடது பக்கம்', 'ta')).toBe('left');
    expect(ans('ऊपर की ओर', 'hi')).toBe('up');
    expect(ans('ಎಡಗಡೆ', 'kn')).toBe('left');
  });
  it('a correction takes the last direction', () => {
    expect(ans('up no down', 'en')).toBe('down'); // change of mind within one phrase: this E
    expect(ans('up, no, sorry, down', 'en')).toBe('down');
    expect(ans('no, left', 'en')).toBe('fix:left');
    expect(ans('இல்ல இடது', 'ta')).toBe('fix:left');
    expect(ans('नहीं, दाएं', 'hi')).toBe('fix:right');
  });
  it("can't see wins, even with नहीं inside it", () => {
    expect(ans('नहीं दिख रहा', 'hi')).toBe('cantsee');
    expect(ans("I can't see it", 'en')).toBe('cantsee');
    expect(ans('Kansi', 'en')).toBe('cantsee'); // how Sarvam writes a far "can't see" (voice eval, 30 Nov)
    expect(ans('Kandsi.', 'en')).toBe('cantsee');
    expect(ans('ஒன்னும் தெரியல', 'ta')).toBe('cantsee');
  });
  it('unclear is never a guess', () => {
    expect(ans('', 'en')).toBe('unclear');
    expect(ans('hello', 'en')).toBe('unclear');
    expect(ans('up down', 'en')).toBe('unclear');
    expect(ans('what was that', 'ta')).toBe('unclear');
  });
  it('alternatives: first clear one wins', () => {
    expect(parseAlternatives(['hello', 'left'], 'en')).toEqual({ kind: 'answer', answer: 'left', correction: false });
  });
});

describe('real-speech misses (family test, 30 Nov)', () => {
  it('"Can see." alone is can\'t see (dropped t); inside a longer reply it is not', () => {
    expect(ans('Can see.', 'en')).toBe('cantsee');
    expect(ans('can see', 'ta')).toBe('cantsee');
    expect(ans('I can see it, up', 'en')).toBe('up');
    expect(ans('I can see', 'en')).toBe('unclear');
  });
});

describe('plausible near-miss direction words answer instead of re-asking', () => {
  it('maps sound-alikes and one-letter misses', () => {
    expect(ans('lift', 'en')).toBe('left');
    expect(ans('laft', 'en')).toBe('left');
    expect(ans('ride', 'en')).toBe('right');
    expect(ans('righ', 'en')).toBe('right');
    expect(ans('dawn', 'en')).toBe('down');
    expect(ans('app', 'en')).toBe('up');
  });
  it('noise and long talk stay unclear', () => {
    for (const t of ['banana', 'hello there', 'what is the weather today', 'mmm']) expect(ans(t, 'en')).toBe('unclear');
  });
});

describe('negation after the direction asks again (not scored)', () => {
  it('Tamil, Hindi, Kannada: direction then a no word', () => {
    expect(ans('வலது இல்ல', 'ta')).toBe('unclear');
    expect(ans('வலது இல்லை', 'ta')).toBe('unclear');
    expect(ans('नीचे ना', 'hi')).toBe('unclear');
    expect(ans('दाएं नहीं', 'hi')).toBe('unclear');
    expect(ans('ಬಲ ಇಲ್ಲ', 'kn')).toBe('unclear');
    expect(ans('ಎಡ ಅಲ್ಲ', 'kn')).toBe('unclear');
  });
  it('English: "not left" and "left no"', () => {
    expect(ans('not left', 'en')).toBe('unclear');
    expect(ans("it's not right", 'en')).toBe('unclear');
    expect(ans('left no', 'en')).toBe('unclear');
  });
  it('a no before the direction is still a correction', () => {
    expect(ans('no, left', 'en')).toBe('fix:left');
    expect(ans('नहीं, दाएं', 'hi')).toBe('fix:right');
    expect(ans('இல்ல இடது', 'ta')).toBe('fix:left');
    expect(ans('ಇಲ್ಲ ಎಡ', 'kn')).toBe('fix:left');
  });
});

describe('sound-alike words only count when they are the whole reply', () => {
  it('one word: a near-miss still answers', () => {
    expect(ans('laft', 'en')).toBe('left');
    expect(ans('night', 'en')).toBe('right');
  });
  it('inside a sentence: night, fight, bright are not right', () => {
    for (const t of ['good night', 'it is a fight', 'bright sun today']) expect(ans(t, 'en')).toBe('unclear');
  });
});

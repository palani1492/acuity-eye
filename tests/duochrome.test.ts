import { describe, it, expect } from 'vitest';
import { parseDuo, parseDuoAlternatives, DUO_NOTE } from '../web/src/duochrome';
import { swipeDir } from '../web/src/swipe';

describe('duochrome voice answers', () => {
  it.each([
    ['red', 'en', 'red'],
    ['the green side is clearer', 'en', 'green'],
    ['both the same', 'en', 'same'],
    ['சிவப்பு', 'ta', 'red'],
    ['பச்சை பக்கம்', 'ta', 'green'],
    ['ஒன்றுதான்', 'ta', 'same'],
    ['லால்', 'hi', null],
    ['लाल', 'hi', 'red'],
    ['हरा', 'hi', 'green'],
    ['एक जैसा', 'hi', 'same'],
    ['ಕೆಂಪು', 'kn', 'red'],
    ['ಹಸಿರು', 'kn', 'green'],
    ['ಒಂದೇ', 'kn', 'same'],
    ['ರೆಡ್', 'kn', 'red'],
    ['सेम', 'hi', 'same'],
  ] as const)('%s (%s) → %s', (text, lang, want) => {
    expect(parseDuo(text, lang)).toBe(want);
  });
  it('unclear or contradictory answers are null (re-ask, never scored)', () => {
    expect(parseDuo('', 'en')).toBeNull();
    expect(parseDuo('hmm not sure', 'en')).toBeNull();
    expect(parseDuo('red no green', 'en')).toBeNull();
    expect(parseDuoAlternatives(['hmm', 'green'], 'en')).toBe('green');
  });
  it('each answer has a hint line; none of them is a verdict', () => {
    expect(Object.keys(DUO_NOTE).sort()).toEqual(['green', 'red', 'same']);
  });
});

describe('screener swipe', () => {
  it('needs 40 px and the longer axis wins', () => {
    expect(swipeDir(60, 5)).toBe('right');
    expect(swipeDir(-60, 10)).toBe('left');
    expect(swipeDir(8, 70)).toBe('down');
    expect(swipeDir(-8, -70)).toBe('up');
    expect(swipeDir(39, 0)).toBeNull();
    expect(swipeDir(30, 30)).toBeNull();
    expect(swipeDir(50, 50)).toBeNull(); // perfect diagonal is ambiguous
    expect(swipeDir(50, 49)).toBe('right');
  });
});

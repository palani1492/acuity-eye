import { describe, it, expect } from 'vitest';
import { parseYesNo, parseDigit, firstClear } from '../web/src/replies';

describe('yes/no', () => {
  it.each([
    ['yes', 'en', 'yes'],
    ['No.', 'en', 'no'],
    ['ஆமா', 'ta', 'yes'],
    ['இல்லை', 'ta', 'no'],
    ['இல்லீங்க', 'ta', 'no'],
    ['हाँ जी', 'hi', 'yes'],
    ['जी नहीं', 'hi', 'no'],
    ['नहीं', 'hi', 'no'],
    ['ಹೌದು', 'kn', 'yes'],
    ['ಇಲ್ಲ', 'kn', 'no'],
    ['అవును', 'te', 'yes'],
    ['haan', 'ta', 'yes'],
  ] as const)('%s (%s) → %s', (text, lang, want) => expect(parseYesNo(text, lang)).toBe(want));

  it('unclear when both or neither', () => {
    expect(parseYesNo('yes no', 'en')).toBeNull();
    expect(parseYesNo('maybe later', 'en')).toBeNull();
    expect(parseYesNo('', 'ta')).toBeNull();
  });
});

describe('digits', () => {
  it.each([
    ['5', 'en', 5],
    ['five', 'en', 5],
    ['it is 7', 'en', 7],
    ['அஞ்சு', 'ta', 5],
    ['எட்டு', 'ta', 8],
    ['पाँच', 'hi', 5],
    ['ಮೂರು', 'kn', 3],
    ['ఆరు', 'te', 6],
  ] as const)('%s (%s) → %d', (text, lang, want) => expect(parseDigit(text, lang)).toBe(want));

  it('two different digits or none → null', () => {
    expect(parseDigit('3 or 8', 'en')).toBeNull();
    expect(parseDigit('nothing', 'en')).toBeNull();
  });

  it('firstClear takes the first alternative that parses', () => {
    expect(firstClear(['hmm', 'six'], 'en', parseDigit)).toBe(6);
  });
});

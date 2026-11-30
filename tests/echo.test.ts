import { describe, expect, it } from 'vitest';
import { echoWords, isEcho } from '../web/src/replies';

const q = (t: string) => new Set(echoWords(t));

describe('barge-in echo filter', () => {
  const diabetes = q('Do you have diabetes? Say yes or no.');
  it('takes a short answer that is not the question', () => {
    expect(isEcho('no', q('Do you have diabetes?'))).toBe(false);
    expect(isEcho('Yes.', q('Do you have diabetes?'))).toBe(false);
    expect(isEcho('இல்லை', q('உங்களுக்கு சர்க்கரை நோய் இருக்கிறதா?'))).toBe(false);
  });
  it('drops the question heard back, whole or in pieces', () => {
    expect(isEcho('do you have diabetes', diabetes)).toBe(true);
    expect(isEcho('yes or no', diabetes)).toBe(true);
    expect(isEcho('no', diabetes)).toBe(true); // the question says "no" itself: wait for the end
    expect(isEcho('இருக்கிறதா இல்லையா', q('சர்க்கரை நோய் இருக்கிறதா இல்லையா?'))).toBe(true);
  });
  it('drops long phrases and empty text', () => {
    expect(isEcho('no I do not have it at all', q('Any eye pain?'))).toBe(true);
    expect(isEcho('  ', q('Any eye pain?'))).toBe(true);
  });
});

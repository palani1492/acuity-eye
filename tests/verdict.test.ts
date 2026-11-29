import { describe, it, expect } from 'vitest';
import { verdict, eyePasses, onlyBorderline, borderlineEyes } from '../web/src/verdict';
import { lineByName } from '../web/src/optics';
import type { EyeResult } from '../web/src/store';

const eye = (line: string | null, pin?: string | null): EyeResult => ({
  line,
  logmar: line ? lineByName(line).logmar : 1.3,
  trials: 10,
  ...(pin !== undefined ? { pinhole: { line: pin, logmar: pin ? lineByName(pin).logmar : 1.3, trials: 8 } } : {}),
});

describe('verdict', () => {
  it('green only when both eyes reach the pass line', () => {
    expect(verdict({ right: eye('6/6'), left: eye('6/12') }, '6/12')).toBe('green');
    expect(verdict({ right: eye('6/6'), left: eye('6/12') }, '6/9')).toBe('amber');
  });
  it('never green with an eye untested', () => {
    expect(verdict({ right: eye('6/6') }, '6/12')).toBe('amber');
  });
  it('amber when the pinhole helps by a line or more (glasses likely)', () => {
    expect(verdict({ right: eye('6/24', '6/9'), left: eye('6/6') }, '6/12')).toBe('amber');
  });
  it('red when the pinhole does not help', () => {
    expect(verdict({ right: eye('6/36', '6/36'), left: eye('6/6') }, '6/12')).toBe('red');
  });
  it('red when an eye cannot see the 6/60 E and the pinhole was skipped or did not help', () => {
    expect(verdict({ right: eye('6/6'), left: eye(null) }, '6/12')).toBe('red');
    expect(verdict({ right: eye('6/6'), left: eye(null, null) }, '6/12')).toBe('red');
  });
  it('a 6/60 eye that the pinhole lifts to 6/12 is amber (strong glasses), not red', () => {
    expect(verdict({ right: eye('6/60', '6/12'), left: eye('6/6') }, '6/12')).toBe('amber');
  });
  it('a borderline pass is never green: amber, with that eye named', () => {
    const edge = { ...eye('6/12'), borderline: true as const };
    expect(verdict({ right: edge, left: eye('6/6') }, '6/12')).toBe('amber');
    expect(onlyBorderline({ right: edge, left: eye('6/6') }, '6/12')).toBe(true);
    expect(borderlineEyes({ right: edge, left: edge })).toEqual(['right', 'left']);
  });
  it('borderline never softens red or amber, and clean eyes stay green', () => {
    const edge = (l: string) => ({ ...eye(l), borderline: true as const });
    expect(verdict({ right: edge('6/18'), left: eye('6/6') }, '6/12')).toBe('amber'); // fails, pinhole not tried
    expect(verdict({ right: { ...eye('6/36', '6/36'), borderline: true as const }, left: eye('6/6') }, '6/12')).toBe('red');
    expect(onlyBorderline({ right: edge('6/18'), left: eye('6/6') }, '6/12')).toBe(false);
    expect(verdict({ right: eye('6/9'), left: eye('6/12') }, '6/12')).toBe('green');
  });
  it('pass line boundary is inclusive', () => {
    expect(eyePasses(eye('6/18'), '6/18')).toBe(true);
    expect(eyePasses(eye('6/24'), '6/18')).toBe(false);
  });
});

import { urgent, personLight, nearPasses, readerPower } from '../web/src/verdict';

describe('red flags, near, readers', () => {
  const good = { id: 'x', name: 'A', age: 50, at: '', distanceMm: 3000, right: { line: '6/6', logmar: 0, trials: 8 }, left: { line: '6/6', logmar: 0, trials: 8 } };
  it('any urgent symptom makes the person red even with perfect charts', () => {
    expect(personLight({ ...good, flags: { curtain: true } }, '6/12')).toBe('red');
    expect(urgent({ flags: { diabetes: true } })).toBe(false);
    expect(personLight({ ...good, flags: { diabetes: true } }, '6/12')).toBe('green');
  });
  it('a positive Amsler grid lifts green to amber', () => {
    expect(personLight({ ...good, amsler: { left: true } }, '6/12')).toBe('amber');
  });
  it('near passes at N6 or finer (WHO)', () => {
    expect(nearPasses(6)).toBe(true);
    expect(nearPasses(5)).toBe(true);
    expect(nearPasses(8)).toBe(false);
    expect(nearPasses(null)).toBe(false);
  });
  it('reader power by age, none under 40', () => {
    expect(readerPower(38)).toBeNull();
    expect(readerPower(null)).toBeNull();
    expect(readerPower(42)).toBe('+1.00');
    expect(readerPower(52)).toBe('+2.00');
    expect(readerPower(71)).toBe('+2.50');
  });
});

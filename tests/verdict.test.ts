import { describe, it, expect } from 'vitest';
import { verdict, eyePasses } from '../web/src/verdict';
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
  it('pass line boundary is inclusive', () => {
    expect(eyePasses(eye('6/18'), '6/18')).toBe(true);
    expect(eyePasses(eye('6/24'), '6/18')).toBe(false);
  });
});

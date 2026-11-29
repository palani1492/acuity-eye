import { describe, it, expect } from 'vitest';
import { write, getPeople, getSettings, DEFAULT_SETTINGS } from '../web/src/store';
import { getSessions, localDay } from '../web/src/screener';

describe('damaged storage reads as empty, never a crash (bug hunt 30 Nov)', () => {
  for (const bad of [null, 'abc', 5, { a: 1 }, [1, 2, null], [null]]) {
    it(`people = ${JSON.stringify(bad)}`, () => {
      write('people', bad);
      expect(getPeople()).toEqual([]);
      write('screens', bad);
      expect(getSessions()).toEqual([]);
    });
  }
  it('keeps good entries next to bad ones; a session without a people list is dropped', () => {
    write('people', [null, { id: 'a', name: 'Ravi' }, 3]);
    expect(getPeople().map((p) => p.id)).toEqual(['a']);
    write('screens', [{ id: 's', people: 'x' }, { id: 't', people: [] }]);
    expect(getSessions().map((s) => s.id)).toEqual(['t']);
  });
  it('settings that are not an object fall back to the defaults', () => {
    for (const bad of [null, 'abc', [1]]) {
      write('settings', bad);
      expect(getSettings()).toEqual(DEFAULT_SETTINGS);
    }
  });
});

describe('localDay', () => {
  it('uses the local calendar day, not the UTC one', () => {
    const d = new Date(2026, 10, 30, 1, 30); // 1:30 am local on 30 Nov
    expect(localDay(d.toISOString())).toBe('2026-11-30');
    expect(localDay('garbage-in')).toBe('garbage-in'.slice(0, 10));
  });
});

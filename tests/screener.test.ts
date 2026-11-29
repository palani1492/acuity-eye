import { describe, it, expect } from 'vitest';
import { summary, sessionCsv, refer, saveSession, getSessions, SCREEN_PASS_NEEDED, type Session } from '../web/src/screener';
import { Staircase, seededRng } from '../web/src/staircase';

const s: Session = {
  id: 's1',
  group: 'Class 5B',
  passLine: '6/9',
  distanceMm: 3000,
  at: '2026-11-30T04:00:00Z',
  people: [
    { name: 'Ravi', age: 10, right: true, left: true },
    { name: 'Meena', age: 9, right: false, left: true },
    { name: 'Absent', age: null, right: null, left: null },
  ],
};

describe('screener', () => {
  it('summary counts only people actually tested; one failed eye = refer', () => {
    expect(refer(s.people[1])).toBe(true);
    expect(summary(s)).toEqual({ tested: 2, referred: 1, passed: 1 });
  });
  it('csv has one row per person with plain labels', () => {
    const csv = sessionCsv(s, { pass: 'pass', refer: 'refer', notTested: 'not tested' });
    const rows = csv.trim().split('\r\n');
    expect(rows).toHaveLength(4);
    expect(rows[2]).toBe('"Class 5B","2026-11-30","6/9","3","Meena","9","refer","pass","refer","20/30","0.18"');
  });
  it('sessions persist and update in place', () => {
    saveSession(s);
    saveSession({ ...s, group: 'Class 5C' });
    expect(getSessions()).toHaveLength(1);
    expect(getSessions()[0].group).toBe('Class 5C');
  });
  it('fixed-line 4 of 5: two misses refer, four right pass', () => {
    const run = (pattern: boolean[]) => {
      const st = new Staircase({ mode: 'fixed', fixedLine: '6/9', passNeeded: SCREEN_PASS_NEEDED, rng: seededRng(3) });
      let i = 0;
      for (let t = st.next(); t; t = st.next()) st.answer(pattern[i++] ? t.dir : 'cantsee');
      return st.result().passed;
    };
    expect(run([true, true, true, true])).toBe(true);
    expect(run([true, false, true, false])).toBe(false);
    expect(run([true, true, false, true, true])).toBe(true);
  });
});

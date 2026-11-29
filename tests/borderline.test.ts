import { describe, it, expect } from 'vitest';
import { Staircase, seededRng } from '../web/src/staircase';
import { isBorderline, tallies, BORDERLINE_RULE } from '../web/src/borderline';

/**
 * Drive a staircase with a script: plan[lineIdx] is a string of R (right) / W (wrong) answers for the E's shown on
 * that line in order, the probe E first. Lines not in the plan are answered right.
 */
function run(plan: Record<number, string>, opts: ConstructorParameters<typeof Staircase>[0] = {}) {
  const st = new Staircase({ rng: seededRng(11), ...opts });
  for (let t = st.next(); t; t = st.next()) {
    const k = st.history().filter((h) => h.lineIdx === t.lineIdx).length;
    st.answer((plan[t.lineIdx]?.[k] ?? 'R') === 'R' ? t.dir : 'cantsee');
  }
  return st;
}
// Pass line 6/12 = index 4. Lines: 0 6/60, 1 6/36, 2 6/24, 3 6/18, 4 6/12, 5 6/9, 6 6/6.
const MISS_AT_6_9 = { 5: 'WWWW' };

describe('borderline eyes (pass line 6/12, 3 of 5)', () => {
  it('a clean pass at the pass line is not borderline', () => {
    const st = run({ ...MISS_AT_6_9, 4: 'RRRR' });
    expect(st.result().line).toBe('6/12');
    expect(isBorderline(st, '6/12')).toBe(false);
  });
  it('a pass with one wrong answer is not borderline by default, but is under the strict rule', () => {
    const st = run({ ...MISS_AT_6_9, 4: 'RRWRR' });
    expect(st.result().line).toBe('6/12');
    expect(BORDERLINE_RULE).toBe('narrow');
    expect(isBorderline(st, '6/12')).toBe(false);
    expect(isBorderline(st, '6/12', 'any-wrong')).toBe(true);
  });
  it('a pass with two wrong answers (all five E\'s needed) is borderline', () => {
    const st = run({ ...MISS_AT_6_9, 4: 'RRWWRR' });
    expect(isBorderline(st, '6/12')).toBe(true);
  });
  it('one line finer than the pass line: shaky pass at 6/9 is borderline, clean is not', () => {
    expect(isBorderline(run({ 6: 'WWWW', 5: 'RRWWRR' }), '6/12')).toBe(true);
    expect(isBorderline(run({ 6: 'WWWW', 5: 'RRRR' }), '6/12')).toBe(false);
  });
  it('one line short (6/18): failing 6/12 by one right answer is borderline, failing clearly is not', () => {
    const narrow = run({ 4: 'WRWRWW' }); // 6/12 line: probe wrong, then R W R W W => 2 right 3 wrong
    expect(narrow.result().line).toBe('6/18');
    expect(isBorderline(narrow, '6/12')).toBe(true);
    const clear = run({ 4: 'WWWW' });
    expect(clear.result().line).toBe('6/18');
    expect(isBorderline(clear, '6/12')).toBe(false);
  });
  it('two or more lines away from the pass line is never borderline', () => {
    expect(isBorderline(run({ 6: 'RRWWRR' }), '6/12', 'any-wrong')).toBe(false); // 6/6, shaky, but 2 lines finer
    expect(isBorderline(run({ 3: 'WRWRWW' }), '6/12')).toBe(false); // ends at 6/24, 2 lines short
  });
  it('an eye that sees nothing is not borderline', () => {
    const st = run({ 0: 'WWWW' });
    expect(st.result().line).toBeNull();
    expect(isBorderline(st, '6/12')).toBe(false);
  });
  it('tallies follow undo exactly', () => {
    const st = new Staircase({ rng: seededRng(5) });
    const a = st.next()!;
    st.answer(a.dir);
    const b = st.next()!;
    st.answer('cantsee');
    st.undo();
    expect(tallies(st).size).toBe(0); // probe answers are not line tallies
    expect(st.history()).toHaveLength(1);
    expect(st.next()!.lineIdx).toBe(b.lineIdx);
  });
});

describe('borderline eyes (screener: one line, 4 of 5)', () => {
  const fixed = (s: string) => {
    const st = new Staircase({ mode: 'fixed', fixedLine: '6/12', passNeeded: 4, rng: seededRng(2) });
    let i = 0;
    for (let t = st.next(); t; t = st.next()) st.answer(s[i++] === 'R' ? t.dir : 'cantsee');
    return st;
  };
  it('4 right with no wrong answer: clean pass', () => expect(isBorderline(fixed('RRRR'), '6/12')).toBe(false));
  it('4 right, 1 wrong: borderline', () => expect(isBorderline(fixed('RRWRR'), '6/12')).toBe(true));
  it('3 right, 2 wrong (one short): borderline', () => expect(isBorderline(fixed('RWRRW'), '6/12')).toBe(true));
  it('clear fail: not borderline', () => expect(isBorderline(fixed('WW'), '6/12')).toBe(false));
});

describe('screen limit in the staircase', () => {
  it('maxIdx ends the chart: a perfect observer stops at the last drawable line and the result says so', () => {
    const st = new Staircase({ rng: seededRng(3), maxIdx: 5 });
    let seenIdx = 0;
    for (let t = st.next(); t; t = st.next()) {
      seenIdx = Math.max(seenIdx, t.lineIdx);
      st.answer(t.dir);
    }
    expect(seenIdx).toBe(5);
    const r = st.result();
    expect(r.line).toBe('6/9');
    expect(r.limited).toBe(true);
  });
  it('without maxIdx a perfect observer reaches 6/6 and is not "limited"', () => {
    const st = new Staircase({ rng: seededRng(3) });
    for (let t = st.next(); t; t = st.next()) st.answer(t.dir);
    expect(st.result().line).toBe('6/6');
    expect(st.result().limited).toBe(false);
  });
  it('a chart cut at 6/9 where the person only sees 6/12 is not "limited"', () => {
    const st = new Staircase({ rng: seededRng(3), maxIdx: 5 });
    for (let t = st.next(); t; t = st.next()) st.answer(t.lineIdx <= 4 ? t.dir : 'cantsee');
    expect(st.result().line).toBe('6/12');
    expect(st.result().limited).toBe(false);
  });
});

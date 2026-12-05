import { describe, it, expect } from 'vitest';
import { Staircase, seededRng, type Dir, type Answer } from '../web/src/staircase';
import { LINES, lineIndex } from '../web/src/optics';

/** A perfect observer who sees every line down to `finest` (inclusive) and says "can't see" below it. */
function observer(finest: string | null) {
  const limit = finest === null ? -1 : lineIndex(finest);
  return (lineIdx: number, dir: Dir): Answer => (lineIdx <= limit ? dir : 'cantsee');
}

function run(s: Staircase, see: (i: number, d: Dir) => Answer, max = 200) {
  let n = 0;
  for (let t = s.next(); t; t = s.next()) {
    s.answer(see(t.lineIdx, t.dir));
    if (++n > max) throw new Error('did not stop');
  }
  return s.result();
}

describe('staircase (threshold mode)', () => {
  for (const finest of ['6/60', '6/36', '6/24', '6/18', '6/12', '6/9', '6/6']) {
    it(`a perfect observer who sees down to ${finest} scores ${finest}`, () => {
      const r = run(new Staircase({ rng: seededRng(1) }), observer(finest));
      expect(r.line).toBe(finest);
    });
  }

  it('someone who sees nothing scores worse than 6/60', () => {
    const r = run(new Staircase({ rng: seededRng(2) }), observer(null));
    expect(r.line).toBeNull();
    expect(r.logmar).toBeGreaterThan(1);
  });

  it('a line passes on more than half: 3 of 5 (WHO), and stops early', () => {
    const s = new Staircase({ rng: seededRng(3), mode: 'fixed', fixedLine: '6/12' });
    const answers: Answer[] = [];
    let t = s.next();
    let k = 0;
    while (t) {
      // wrong, right, wrong, right, right
      const a: Answer = [0, 2].includes(k) ? 'cantsee' : t.dir;
      answers.push(a);
      s.answer(a);
      k++;
      t = s.next();
    }
    expect(answers).toHaveLength(5);
    expect(s.result().passed).toBe(true);
  });

  it('fails a line as soon as 3 are wrong', () => {
    const s = new Staircase({ rng: seededRng(4), mode: 'fixed', fixedLine: '6/9' });
    let n = 0;
    for (let t = s.next(); t; t = s.next()) (s.answer('cantsee'), n++);
    expect(n).toBe(3);
    expect(s.result().passed).toBe(false);
  });

  it('passNeeded can be raised to 4 of 5 (Indian school practice)', () => {
    const s = new Staircase({ rng: seededRng(5), mode: 'fixed', fixedLine: '6/9', passNeeded: 4 });
    let k = 0;
    for (let t = s.next(); t; t = s.next()) s.answer(k++ === 0 ? 'cantsee' : t.dir === 'up' && k === 2 ? 'down' : t.dir);
    expect(s.result().trials).toBeLessThanOrEqual(5);
  });

  it('draws each direction independently: repeats happen, and each direction is about 1 in 4', () => {
    const rng = seededRng(6);
    const s = new Staircase({ rng: seededRng(6), passNeeded: 5 });
    const seq: Dir[] = [];
    for (let t = s.next(); t && seq.length < 4000; t = s.next()) {
      seq.push(t.dir);
      s.answer(t.dir);
    }
    void rng;
    const repeats = seq.filter((d, i) => i > 0 && d === seq[i - 1]).length;
    // independent draws repeat about 1 time in 4 (a no-repeat rule gives exactly 0)
    expect(repeats).toBeGreaterThan(0);
    const share = repeats / (seq.length - 1);
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.4);
  });

  it('undo replaces the last answer and shows the same E again', () => {
    const s = new Staircase({ rng: seededRng(7) });
    const t1 = s.next()!;
    s.answer(t1.dir === 'up' ? 'down' : 'up'); // wrong by mistake
    s.undo();
    const again = s.next()!;
    expect(again).toEqual(t1);
    s.answer(t1.dir);
    expect(s.history()[0].answer).toBe(t1.dir);
    expect(s.history()).toHaveLength(1);
  });

  it('a perfect 6/6 observer finishes in a handful of trials', () => {
    const r = run(new Staircase({ rng: seededRng(8) }), observer('6/6'));
    expect(r.trials).toBeLessThanOrEqual(LINES.length + 3);
  });
});

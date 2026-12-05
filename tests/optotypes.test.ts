import { describe, it, expect } from 'vitest';
import { SymbolStair, guessPassChance, GLYPHS, SLOAN, PICTURES, CHARTS, capLight, symbolFromKey, isPreviewChart } from '../web/src/optotypes';
import { LINES } from '../web/src/optics';
import { seededRng } from '../web/src/staircase';

const finestSeen = (finest: string | null) => (lineIdx: number) => finest !== null && lineIdx <= LINES.findIndex((l) => l.name === finest);

function run(chart: 'letters' | 'pictures', seed: number, sees: (i: number) => boolean, opts = {}) {
  const st = new SymbolStair(chart, { seed, ...opts });
  for (let t = st.next(); t; t = st.next()) st.answer(sees(t.lineIdx) ? t.dir : 'cantsee');
  return st;
}

describe('pass rules (chance of passing a 5-symbol line by guessing)', () => {
  it('letters 3 of 5 at 1/10 is 0.86%, below the E at 4 of 5 (1.56%) and far below the E at 3 of 5 (10.4%)', () => {
    expect(guessPassChance(0.1, 5, 3)).toBeCloseTo(0.0086, 4);
    expect(guessPassChance(0.25, 5, 4)).toBeCloseTo(0.0156, 4);
    expect(guessPassChance(0.25, 5, 3)).toBeCloseTo(0.1035, 3);
    expect(guessPassChance(CHARTS.letters.guess, 5, CHARTS.letters.passNeeded!)).toBeLessThan(guessPassChance(0.25, 5, 4));
  });
  it('pictures use the E screener rule, 4 of 5', () => {
    expect(CHARTS.pictures.passNeeded).toBe(4);
    expect(CHARTS.pictures.symbols).toHaveLength(4);
    expect(CHARTS.letters.symbols).toHaveLength(10);
  });
});

describe('SymbolStair', () => {
  for (const finest of ['6/60', '6/24', '6/9', '6/6']) {
    it(`letters: a reader who sees down to ${finest} scores ${finest}`, () => {
      expect(run('letters', 3, finestSeen(finest)).result().line).toBe(finest);
    });
  }
  it('pictures: sees nothing scores worse than 6/60', () => {
    const r = run('pictures', 4, finestSeen(null)).result();
    expect(r.line).toBeNull();
    expect(r.logmar).toBeGreaterThan(1);
  });
  it('draws symbols independently (repeats allowed), and every symbol comes from the chart', () => {
    for (const chart of ['letters', 'pictures'] as const) {
      const st = new SymbolStair(chart, { seed: 9 });
      const seen = new Set<string>();
      for (let t = st.next(); t; t = st.next()) {
        expect(CHARTS[chart].symbols).toContain(t.dir);
        seen.add(t.dir);
        st.answer(t.dir);
      }
      expect(seen.size).toBeGreaterThan(2);
    }
    // across many runs, independent draws do repeat a symbol now and then
    let repeats2 = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const st = new SymbolStair('letters', { seed });
      let prev = '';
      for (let t = st.next(); t; t = st.next()) {
        if (t.dir === prev) repeats2++;
        prev = t.dir;
        st.answer(t.dir);
      }
    }
    expect(repeats2).toBeGreaterThan(0);
  });
  it('next() is stable until answered, and undo shows the same symbol again ("no, D")', () => {
    const st = new SymbolStair('letters', { seed: 5 });
    const a = st.next()!;
    expect(st.next()).toEqual(a);
    st.answer('cantsee');
    expect(st.history()).toHaveLength(1);
    st.undo();
    expect(st.next()).toEqual(a);
    expect(st.history()).toHaveLength(0);
    st.answer(a.dir);
    expect(st.history()).toHaveLength(1);
    expect(st.history()[0].dir).toBe(a.dir);
  });
  it('a wrong letter is wrong, whichever wrong letter it is', () => {
    const st = new SymbolStair('letters', { seed: 6, mode: 'fixed', fixedLine: '6/12' });
    let n = 0;
    for (let t = st.next(); t; t = st.next()) {
      st.answer(SLOAN.find((l) => l !== t.dir)!);
      n++;
    }
    expect(n).toBe(3); // 3 wrong of 5 fails a 3-of-5 line
    expect(st.result().passed).toBe(false);
  });
  it('letters: 3 right of 5 passes a fixed line and stops early', () => {
    const st = new SymbolStair('letters', { seed: 7, mode: 'fixed', fixedLine: '6/12' });
    let n = 0;
    for (let t = st.next(); t; t = st.next()) st.answer(n++ < 3 ? t.dir : 'cantsee');
    expect(n).toBe(3);
    expect(st.result().passed).toBe(true);
  });
  it('pure guessing passes a fixed line about as often as the binomial says (letters ~0.9%, pictures ~1.6%)', () => {
    for (const [chart, p] of [['letters', 0.0086], ['pictures', 0.0156]] as const) {
      const rng = seededRng(11);
      let pass = 0;
      const N = 6000;
      for (let i = 0; i < N; i++) {
        const st = new SymbolStair(chart, { seed: i + 1, mode: 'fixed', fixedLine: '6/12' });
        const alpha = CHARTS[chart].symbols;
        for (let t = st.next(); t; t = st.next()) st.answer(alpha[Math.floor(rng() * alpha.length)]);
        if (st.result().passed) pass++;
      }
      // symbols are drawn independently, so a guesser is right 1 time in n; stay within 2.5x of the binomial
      expect(pass / N).toBeLessThan(p * 2.5);
      expect(pass / N).toBeGreaterThan(p / 3);
    }
  });
});

describe('glyphs and rules', () => {
  it('every Sloan letter and picture has a glyph', () => {
    for (const s of [...SLOAN, ...PICTURES]) expect(GLYPHS[s]?.d, s).toMatch(/^M/);
  });
  it('path coordinates stay close to the 5x5 box (the root svg clips the rest)', () => {
    for (const [s, g] of Object.entries(GLYPHS)) {
      const nums = g.d.replace(/[A-Za-z]/g, ' ').match(/-?\d*\.?\d+/g)!.map(Number);
      for (const n of nums) {
        expect(n, s).toBeGreaterThan(-1.5);
        expect(n, s).toBeLessThan(6);
      }
    }
  });
  it('the pictures preview can never be green; Sloan letters score like the E', () => {
    expect(capLight({ chart: 'letters' }, 'green')).toBe('green');
    expect(capLight({ chart: 'pictures' }, 'green')).toBe('amber');
    expect(capLight({ chart: 'letters' }, 'red')).toBe('red');
    expect(capLight({}, 'green')).toBe('green');
    expect(isPreviewChart('e')).toBe(false);
  });
  it('keyboard: letters answer by their key, pictures by 1 to 4', () => {
    expect(symbolFromKey('letters', 'k')).toBe('K');
    expect(symbolFromKey('letters', 'q')).toBeNull();
    expect(symbolFromKey('pictures', '2')).toBe('ball');
    expect(symbolFromKey('pictures', '5')).toBeNull();
    expect(symbolFromKey('letters', ' ')).toBe('cantsee');
  });
});

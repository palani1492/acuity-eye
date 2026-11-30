import { describe, expect, it } from 'vitest';
import { clinicianSummary } from '../web/src/clinician';
import type { Person } from '../web/src/store';

const base: Person = { id: 'x', name: 'Amma', age: 54, at: '2026-11-30T05:00:00Z', distanceMm: 3000 };
const o = { dateText: '30 Nov 2026', passLine: '6/12', outcome: 'amber: Distance vision is weak.', link: 'https://a.example/#/r/abc' };

describe('clinician summary', () => {
  it('uses Snellen, logMAR and N-size, with the pinhole result per eye', () => {
    const s = clinicianSummary(
      { ...base, right: { line: '6/18', logmar: 0.48, trials: 12, pinhole: { line: '6/9', logmar: 0.18, trials: 8 } }, left: { line: '6/9', logmar: 0.18, trials: 10 }, near: { n: 8, trials: 4 } },
      o,
    );
    expect(s).toContain('RE: 6/18 (logMAR 0.48) | pinhole 6/9 (logMAR 0.18), improved');
    expect(s).toContain('LE: 6/9 (logMAR 0.18)');
    expect(s).toContain('Near (binocular, 40 cm): N8');
    expect(s).toContain('tumbling E at 3 m');
    expect(s).toContain('not a prescription');
    expect(s).toContain(o.link);
  });

  it('marks borderline, limited, not-seen and no-improvement eyes', () => {
    const s = clinicianSummary(
      { ...base, right: { line: '6/9', logmar: 0.18, trials: 9, borderline: true, limited: true }, left: { line: null, logmar: 1.1, trials: 5, pinhole: { line: null, logmar: 1.1, trials: 5 } } },
      o,
    );
    expect(s).toContain('RE: ≥ 6/9 (logMAR 0.18), borderline');
    expect(s).toContain('LE: worse than 6/60');
    expect(s).toContain('no improvement');
    expect(s).toContain('Near: not tested');
  });

  it('lists warning signs and labels the extra checks as hints', () => {
    const s = clinicianSummary(
      { ...base, flags: { pain: true, diabetes: true }, duo: { right: 'red', left: 'same' }, amsler: { left: true }, colour: 'possible-rg', chart: 'letters' },
      o,
    );
    expect(s).toContain('Reported warning signs: eye pain or red eye, diabetes');
    expect(s).toContain('Hints (self-reported, not diagnostic): Duochrome: RE red sharper, LE equal; Amsler: distortion reported LE; Colour plates: possible red-green deficiency');
    expect(s).toContain('Sloan letters at 3 m');
  });
});

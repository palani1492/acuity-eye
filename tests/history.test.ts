import { describe, it, expect, beforeEach } from 'vitest';
import { HISTORY_CAP, historyOf, recordCheck, snapshot, trendLines, trendOf, sparklineSvg, findByName } from '../web/src/history';
import { getPeople, write, type CheckEntry, type Person } from '../web/src/store';
import { t } from '../web/src/i18n';
import { followUpDue, followCounts, isReferred, DAY_MS } from '../web/src/followup';
import { needsDoctor } from '../web/src/verdict';
import { fhirBundle, LOINC_FAR, LOINC_NEAR } from '../web/src/fhir';
import type { Session } from '../web/src/screener';

const eye = (line: string | null, logmar: number) => ({ line, logmar, trials: 10 });
const entry = (at: string, r: string | null, rl: number, l: string | null, ll: number, distanceMm = 3000): CheckEntry => ({
  at,
  distanceMm,
  right: { line: r, logmar: rl },
  left: { line: l, logmar: ll },
  verdict: 'green',
});
const L = (l: string) => Math.log10(Number(l.split('/')[1]) / 6);
const tr = (k: string, v?: Record<string, string | number>) => t(k as never, 'en', v);
const day = (iso: string) => (iso.startsWith('2026-06-12') ? '12 Jun' : iso.slice(0, 10));

beforeEach(() => write('people', []));

describe('history migration', () => {
  it('an old single-result person becomes a one-entry history without losing the result', () => {
    const old: Person = { id: 'a', name: 'Amma', age: 54, at: '2026-06-12T10:00:00Z', distanceMm: 3000, right: eye('6/9', L('6/9')), left: eye('6/12', L('6/12')), near: { n: 8, trials: 5 } };
    write('people', [old]);
    const [p] = getPeople();
    expect(p).toEqual(old); // storage untouched
    const h = historyOf(p, '6/12');
    expect(h).toHaveLength(1);
    expect(h[0]).toMatchObject({ at: old.at, distanceMm: 3000, right: { line: '6/9' }, left: { line: '6/12' }, near: 8, verdict: 'green' });
  });
  it('a person with no result has no history', () => {
    expect(historyOf({ id: 'x', name: 'N', age: null, at: 'z', distanceMm: 3000 })).toEqual([]);
  });
  it('recordCheck seeds the old result, then appends the new run, keeping glasses on file', () => {
    const old: Person = { id: 'a', name: 'Amma', age: 54, at: '2026-06-12T10:00:00Z', distanceMm: 3000, right: eye('6/9', L('6/9')), rx: { at: '2026-01-01' } as never };
    write('people', [old]);
    const next: Person = { id: 'a', name: 'Amma', age: 54, at: '2026-09-01T10:00:00Z', distanceMm: 3000, right: eye('6/12', L('6/12')) };
    recordCheck(next);
    recordCheck({ ...next, left: eye('6/6', 0) }); // same run again: replaces, does not append
    const [p] = getPeople();
    expect(p.history!.map((e) => e.at)).toEqual([old.at, next.at]);
    expect(p.history![1].left?.line).toBe('6/6');
    expect(p.rx).toBeTruthy();
  });
  it('caps at 20 checks, newest kept', () => {
    for (let i = 0; i < 25; i++) recordCheck({ id: 'a', name: 'A', age: 9, at: `2026-01-${String(i + 1).padStart(2, '0')}T00:00:00Z`, distanceMm: 3000, right: eye('6/6', 0) });
    const h = getPeople()[0].history!;
    expect(h).toHaveLength(HISTORY_CAP);
    expect(h[h.length - 1].at).toBe('2026-01-25T00:00:00Z');
  });
  it('finds the same person by name, ignoring case and spaces', () => {
    write('people', [{ id: 'q', name: 'Amma', age: null, at: 'z', distanceMm: 3000 }]);
    expect(findByName('  amma ')?.id).toBe('q');
    expect(findByName('Appa')).toBeUndefined();
    expect(findByName('')).toBeUndefined();
  });
  it('snapshot keeps the verdict string generically', () => {
    const p: Person = { id: 'a', name: 'A', age: 9, at: 'z', distanceMm: 3000, right: eye('6/24', L('6/24')) };
    expect(typeof snapshot(p, '6/12').verdict).toBe('string');
  });
});

describe('trend wording', () => {
  const a = entry('2026-06-12T10:00:00Z', '6/9', L('6/9'), '6/6', 0);
  it('one line worse', () => {
    const b = entry('2026-09-01T10:00:00Z', '6/9', L('6/9'), '6/9', L('6/9'));
    const t1 = trendOf([a, b])!;
    expect(trendLines(t1, tr, day)).toEqual(['Right eye: 6/9, same as 12 Jun', 'Left eye: 6/6 → 6/9 since 12 Jun (one line worse)']);
    expect(t1.worse2).toBe(false);
  });
  it('left eye 6/9 → 6/12 reads like the brief', () => {
    const prev = entry('2026-06-12T10:00:00Z', '6/6', 0, '6/9', L('6/9'));
    const cur = entry('2026-09-01T10:00:00Z', '6/6', 0, '6/12', L('6/12'));
    expect(trendLines(trendOf([prev, cur])!, tr, day)[1]).toBe('Left eye: 6/9 → 6/12 since 12 Jun (one line worse)');
  });
  it('better, and the plural', () => {
    const b = entry('2026-09-01T10:00:00Z', '6/6', 0, '6/6', 0);
    const lines = trendLines(trendOf([entry('2026-06-12T10:00:00Z', '6/24', L('6/24'), '6/12', L('6/12')), b])!, tr, day);
    expect(lines[0]).toBe('Right eye: 6/24 → 6/6 since 12 Jun (4 lines better)');
    expect(lines[1]).toBe('Left eye: 6/12 → 6/6 since 12 Jun (2 lines better)');
  });
  it('flags a drop of 2 or more lines, not 1', () => {
    expect(trendOf([a, entry('2026-09-01T10:00:00Z', '6/18', L('6/18'), '6/6', 0)])!.worse2).toBe(true);
    expect(trendOf([a, entry('2026-09-01T10:00:00Z', '6/12', L('6/12'), '6/6', 0)])!.worse2).toBe(false);
  });
  it('treats "worse than 6/60" as the bottom of the scale', () => {
    const t1 = trendOf([entry('2026-06-12T10:00:00Z', '6/60', L('6/60'), '6/6', 0), entry('2026-09-01T10:00:00Z', null, 1.2, '6/6', 0)])!;
    expect(t1.eyes[0].lines).toBe(-1);
    expect(trendLines(t1, tr, day)[0]).toContain('worse than 6/60');
  });
  it('notes a different distance, and has no trend with one check', () => {
    expect(trendOf([a, entry('2026-09-01T10:00:00Z', '6/9', L('6/9'), '6/6', 0, 2000)])!.distance).toEqual({ from: 3000, to: 2000 });
    expect(trendOf([a])).toBeNull();
    expect(tr('hist.distance', { from: 3, to: 2 })).toContain('3 m');
  });
  it('compares only eyes tested both times', () => {
    const only = { ...a, left: undefined };
    expect(trendOf([only, entry('2026-09-01T10:00:00Z', '6/9', L('6/9'), '6/6', 0)])!.eyes).toHaveLength(1);
  });
  it('sparkline plots one point per check, 6/6 on top, labelled in 6/x', () => {
    const svg = sparklineSvg([a, entry('2026-09-01T10:00:00Z', '6/18', L('6/18'), '6/6', 0)], 'right', 'Right eye')!;
    expect(svg).toContain('data-points="2"');
    expect(svg).toContain('>6/6<');
    expect(svg).toContain('>6/60<');
    expect(sparklineSvg([a], 'right', 'x')).toBeNull();
  });
});

describe('follow-up rules', () => {
  const p: Person = { id: 'a', name: 'A', age: 9, at: '2026-11-01T00:00:00Z', distanceMm: 3000 };
  const day1 = new Date(Date.parse(p.at) + DAY_MS);
  it('only referred results (amber, red) are asked about, from one day later', () => {
    expect(isReferred('amber') && isReferred('red')).toBe(true);
    expect(isReferred('green')).toBe(false);
    expect(isReferred('borderline')).toBe(false);
    expect(followUpDue(p, 'amber', new Date(day1.getTime() - 1))).toBe(false);
    expect(followUpDue(p, 'amber', day1)).toBe(true);
    expect(followUpDue(p, 'green', day1)).toBe(false);
  });
  it('stops once they went, asks again a day after "not yet"', () => {
    expect(followUpDue({ ...p, followUp: { status: 'went', at: p.at } }, 'red', day1)).toBe(false);
    const later = new Date(day1.getTime() + 5 * DAY_MS);
    expect(followUpDue({ ...p, followUp: { status: 'not-yet', at: later.toISOString() } }, 'red', later)).toBe(false);
    expect(followUpDue({ ...p, followUp: { status: 'not-yet', at: p.at } }, 'red', later)).toBe(true);
  });
  it('class summary counts referred, went, booked and not yet', () => {
    const s: Session = {
      id: 's', group: 'g', passLine: '6/9', distanceMm: 3000, at: 'z',
      people: [
        { name: 'a', age: 8, right: false, left: true, followUp: 'went' },
        { name: 'b', age: 8, right: true, left: false },
        { name: 'c', age: 8, right: false, left: false, followUp: 'booked' },
        { name: 'd', age: 8, right: true, left: true, followUp: 'went' },
      ],
    };
    expect(followCounts(s)).toEqual({ referred: 3, went: 1, booked: 1, notYet: 1 });
  });
});

describe('FHIR export', () => {
  const p: Person = { id: 'secret-id', name: 'Amma Kumar', age: 54, at: '2026-06-12T10:00:00Z', distanceMm: 3000, right: { ...eye('6/24', L('6/24')), pinhole: eye('6/9', L('6/9')) }, left: eye(null, 1.2), near: { n: 8, trials: 5 } };
  let n = 0;
  const b = fhirBundle(p, { now: new Date('2026-11-29T00:00:00Z'), uuid: () => `id-${++n}` });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const obs = b.entry.map((e) => e.resource).filter((r) => r.resourceType === 'Observation') as unknown as Array<Record<string, any>>;
  it('is a collection Bundle with a patient and the observations', () => {
    expect(b.resourceType).toBe('Bundle');
    expect(b.type).toBe('collection');
    expect(b.meta.tag[0].code).toBe('export-not-integration');
    expect(b.entry[0].resource.resourceType).toBe('Patient');
    expect(obs).toHaveLength(4); // right, right pinhole, left, near
  });
  it('uses LOINC far uncorrected right/left codes, logMAR value, 6/x text, date and method', () => {
    const right = obs.find((o) => o.code.coding?.[0].code === LOINC_FAR.right)!;
    expect(right.code.coding[0].system).toBe('http://loinc.org');
    expect(right.valueQuantity).toMatchObject({ value: 0.6, unit: 'logMAR' });
    expect(right.component[0].valueString).toBe('6/24');
    expect(right.effectiveDateTime).toBe('2026-06-12T10:00:00Z');
    expect(right.method.text).toBe('tumbling E, phone, screening');
    const left = obs.find((o) => o.code.coding?.[0].code === LOINC_FAR.left)!;
    expect(left.component[0].valueString).toBe('worse than 6/60');
    expect(obs.find((o) => o.code.coding?.[0].code === LOINC_NEAR)!.valueString).toBe('N8');
  });
  it('carries no identifier but the first name', () => {
    const text = JSON.stringify(b);
    expect(b.entry[0].resource).toMatchObject({ name: [{ given: ['Amma'] }] });
    expect(text).not.toContain('secret-id');
    expect(text).not.toContain('Kumar');
    expect(text).not.toContain('"age"');
    expect(text).not.toContain('birthDate');
  });
});

describe('borderline is amber but not a referral', () => {
  const edge = (line: string, lm: number) => ({ ...eye(line, lm), borderline: true as const });
  const base = { id: 'b', name: 'B', age: 30, at: '2026-06-12T10:00:00Z', distanceMm: 3000 };
  it('history keeps the verdict "borderline" and no follow-up card is due for it', () => {
    const p: Person = { ...base, right: edge('6/12', L('6/12')), left: eye('6/6', 0) };
    expect(snapshot(p, '6/12').verdict).toBe('borderline');
    expect(isReferred(snapshot(p, '6/12').verdict)).toBe(false);
    expect(needsDoctor(p, '6/12')).toBe(false);
    // The result screen and the home list pass the light through needsDoctor: green when it is not a referral.
    expect(followUpDue(p, needsDoctor(p, '6/12') ? 'amber' : 'green', new Date('2026-06-14T10:00:00Z'))).toBe(false);
  });
  it('a real fail, a red eye or a grid worry on a borderline eye still refers', () => {
    expect(needsDoctor({ ...base, right: eye('6/24', L('6/24')), left: edge('6/12', L('6/12')) }, '6/12')).toBe(true);
    expect(needsDoctor({ ...base, right: eye(null, 1.3), left: eye('6/6', 0) }, '6/12')).toBe(true);
    expect(needsDoctor({ ...base, right: edge('6/12', L('6/12')), left: eye('6/6', 0), amsler: { right: true } }, '6/12')).toBe(true);
  });
  it('a re-check replaces the same check entry (same `at`), keeps the answer to "did you go", adds no new entry', () => {
    const first: Person = { ...base, right: edge('6/12', L('6/12')), left: eye('6/6', 0) };
    recordCheck(first);
    write('people', getPeople().map((x) => ({ ...x, followUp: { status: 'booked' as const, at: first.at } })));
    const saved = getPeople()[0];
    recordCheck({ ...saved, right: eye('6/9', L('6/9')) });
    const [p] = getPeople();
    expect(p.history).toHaveLength(1);
    expect(p.history![0].right?.line).toBe('6/9');
    expect(p.history![0].verdict).toBe('green');
    expect(p.followUp?.status).toBe('booked');
  });
});

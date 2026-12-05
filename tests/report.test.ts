import { describe, it, expect } from 'vitest';
import { encodeResult, decodeResult, waLink, followUpDays, icsEvent, addDays, toCsv } from '../web/src/report';
import type { Person } from '../web/src/store';

const amma: Person = {
  id: 'abc',
  name: 'அம்மா, Amma',
  age: 54,
  at: '2026-11-29T20:00:00Z',
  distanceMm: 3000,
  right: { line: '6/24', logmar: 0.6, trials: 12, pinhole: { line: '6/9', logmar: 0.18, trials: 10 } },
  left: { line: '6/6', logmar: 0, trials: 9 },
  near: { n: 8, trials: 11 },
  flags: { diabetes: true, curtain: false },
  colour: 'normal',
};

describe('shared result code', () => {
  it('round-trips every result field, Unicode names included, without the local id', () => {
    const code = encodeResult(amma);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/); // URL-safe, no padding
    const back = decodeResult(code)!;
    expect(back.id).toBe('shared');
    const { id: _a, ...rest } = amma;
    const { id: _b, ...got } = back;
    expect(got).toEqual(rest);
  });
  it('rejects junk and wrong versions', () => {
    expect(decodeResult('!!!')).toBeNull();
    expect(decodeResult('')).toBeNull();
    expect(decodeResult(btoa(JSON.stringify({ v: 2, name: 'x', distanceMm: 3000 })))).toBeNull();
    expect(decodeResult(btoa(JSON.stringify({ v: 1, name: 'x', distanceMm: 3000, right: { logmar: 'bad' } })))).toBeNull();
  });
});

describe('shared result flags (borderline, screen limit)', () => {
  const flagged: Person = { ...amma, right: { line: '6/12', logmar: 0.3, trials: 12, borderline: true }, left: { line: '6/9', logmar: 0.18, trials: 9, limited: true, borderline: true } };
  it('round-trip, as two short keys rather than a field inside each eye', () => {
    const code = encodeResult(flagged);
    const raw = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
    expect(raw.bl).toBe('rl');
    expect(raw.lm).toBe('l');
    expect(raw.right.borderline).toBeUndefined();
    const back = decodeResult(code)!;
    expect(back.right).toEqual(flagged.right);
    expect(back.left).toEqual(flagged.left);
  });
  it('old links (no flags) still decode, and a flag typed inside an eye object is ignored', () => {
    expect(decodeResult(encodeResult(amma))!.right).toEqual(amma.right);
    const forged = btoa(JSON.stringify({ v: 1, name: 'x', distanceMm: 3000, right: { line: '6/6', logmar: 0, trials: 3, limited: true, borderline: true } }));
    const back = decodeResult(forged)!;
    expect(back.right).toEqual({ line: '6/6', logmar: 0, trials: 3 });
  });
});

describe('share, reminders, csv', () => {
  it('WhatsApp link has no number and encodes the text', () => {
    expect(waLink('Hi & bye')).toBe('https://wa.me/?text=Hi%20%26%20bye');
  });
  it('follow-up: urgent today, red 2 days, amber a month, green a year', () => {
    expect(followUpDays('red', true)).toBe(0);
    expect(followUpDays('red', false)).toBe(7);
    expect(followUpDays('amber', false)).toBe(30);
    expect(followUpDays('green', false)).toBe(365);
  });
  it('ics is a valid all-day event with escaped text', () => {
    const date = new Date(2026, 11, 13);
    const ics = icsEvent({ uid: 'x@eye', date, title: 'Eye re-check, Amma', note: 'Bring glasses; carry this phone', now: new Date(Date.UTC(2026, 10, 29, 20, 5)) });
    expect(ics).toContain('DTSTART;VALUE=DATE:20261213');
    expect(ics).toContain('DTEND;VALUE=DATE:20261214');
    expect(ics).toContain('SUMMARY:Eye re-check\\, Amma');
    expect(ics).toContain('DESCRIPTION:Bring glasses\; carry this phone');
    expect(ics.split('\r\n')[0]).toBe('BEGIN:VCALENDAR');
    expect(addDays(new Date(2026, 11, 31), 1).getFullYear()).toBe(2027);
  });
  it('csv quotes fields and blocks formula injection', () => {
    expect(toCsv([['Name', 'Right'], ['=HYPERLINK("x")', '6/9'], ['Ravi, K', null]])).toBe('"Name","Right"\r\n"\'=HYPERLINK(""x"")","6/9"\r\n"Ravi, K",""\r\n');
  });
});

describe('forged links are rejected (unsigned data)', () => {
  const link = (right: unknown) => btoa(JSON.stringify({ v: 1, name: 'x', distanceMm: 3000, right }));
  it('logMAR outside -0.3 to 1.3, a missing score, or a line the chart does not have', () => {
    expect(decodeResult(link({ line: '6/6', logmar: 0, trials: 3 }))).not.toBeNull();
    expect(decodeResult(link({ line: null, logmar: 1.3, trials: 3 }))).not.toBeNull();
    expect(decodeResult(link({ line: '6/6', logmar: -0.31, trials: 3 }))).toBeNull();
    expect(decodeResult(link({ line: '6/60', logmar: 1.31, trials: 3 }))).toBeNull();
    expect(decodeResult(link({ line: '6/6', logmar: 99, trials: 3 }))).toBeNull();
    expect(decodeResult(link({ line: '6/6', logmar: null, trials: 3 }))).toBeNull();
    expect(decodeResult(link({ line: '6/5', logmar: 0, trials: 3 }))).toBeNull();
    expect(decodeResult(link({ line: 7, logmar: 0, trials: 3 }))).toBeNull();
    expect(decodeResult(link({ logmar: 0, trials: 3 }))).toBeNull();
  });
  it('a forged pinhole score is checked too', () => {
    expect(decodeResult(link({ line: '6/24', logmar: 0.6, trials: 3, pinhole: { line: '6/6', logmar: -5, trials: 2 } }))).toBeNull();
  });
});

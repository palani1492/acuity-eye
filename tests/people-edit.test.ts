import { beforeEach, describe, expect, it } from 'vitest';
import { deletePerson, getPeople, savePerson, updatePerson, type Person } from '../web/src/store';

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
});

const p = (id: string, name: string): Person => ({ id, name, age: 60, at: '2026-11-30T05:00:00Z', distanceMm: 3000, right: { line: '6/9', logmar: 0.18, trials: 9 }, rx: { right: { sph: -1 } } as Person['rx'] });

describe('edit and delete people', () => {
  it('changes name and age, keeps the checks and glasses, keeps the order', () => {
    savePerson(p('a', 'Amma'));
    savePerson(p('b', 'Appa'));
    const next = updatePerson('a', { name: '  Paati ', age: null });
    expect(next?.name).toBe('Paati');
    expect(getPeople().map((x) => x.name)).toEqual(['Paati', 'Appa']);
    const a = getPeople()[0];
    expect(a.age).toBeNull();
    expect(a.right?.line).toBe('6/9');
    expect(a.rx).toBeTruthy();
  });

  it('a blank name keeps the old one; an unknown id changes nothing', () => {
    savePerson(p('a', 'Amma'));
    expect(updatePerson('a', { name: '   ', age: 61 })?.name).toBe('Amma');
    expect(updatePerson('zz', { name: 'X', age: 1 })).toBeNull();
    expect(getPeople()).toHaveLength(1);
  });

  it('delete removes only that person', () => {
    savePerson(p('a', 'Amma'));
    savePerson(p('b', 'Appa'));
    deletePerson('a');
    expect(getPeople().map((x) => x.id)).toEqual(['b']);
  });
});

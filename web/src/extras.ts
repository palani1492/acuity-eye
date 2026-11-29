/** Result-screen extras built from history, simulator and export modules, kept out of main.ts. */
import { fhirBundle } from './fhir';
import { historyOf, sparklineSvg, trendLines, trendOf, type Trend } from './history';
import { cataractParams, otherSceneSvg, sceneSvg, showCataractView } from './simulate';
import type { EyeResult, Person } from './store';
import { h, svg } from './ui';

type Tx = (key: string, vars?: Record<string, string | number>) => string;

export const fmtDay = (iso: string, bcp47: string) => new Date(iso).toLocaleDateString(bcp47, { day: 'numeric', month: 'short' });

/** Trend of this person against their previous check, null when there is nothing to compare. */
export function personTrend(p: Person): Trend | null {
  return trendOf(historyOf(p));
}

/** One short sentence per eye, e.g. "Left eye: 6/9 → 6/12 since 12 Jun (one line worse)". */
export function trendText(p: Person, tx: Tx, bcp47: string): string[] {
  const t = personTrend(p);
  return t ? trendLines(t, tx, (iso) => fmtDay(iso, bcp47)) : [];
}

/**
 * "Since last time": a sentence and a small sparkline per eye, the distance note, and the 2-line-drop flag.
 * The flag is amber at most and is plain text (not a new light) when the result is already red, so it never overrides a red flag.
 */
export function trendBlock(p: Person, light: string, tx: Tx, bcp47: string, refers = true): HTMLElement | null {
  const t = personTrend(p);
  if (!t) return null;
  const hist = historyOf(p);
  const lines = trendLines(t, tx, (iso) => fmtDay(iso, bcp47));
  const eyes = t.eyes.map((e, i) => {
    const eyeName = tx(e.eye === 'right' ? 'eye.right' : 'eye.left');
    const n = hist.filter((x) => x[e.eye]).length;
    const spark = sparklineSvg(hist, e.eye, tx('hist.spark', { eye: eyeName, n }).replace(/"/g, ''));
    return h('div', { class: 'trend-eye', 'data-testid': `trend-${e.eye}`, 'data-lines': e.lines }, h('p', {}, lines[i]), spark && svg(spark));
  });
  return h(
    'section',
    { class: 'trend', 'data-testid': 'trend' },
    h('h2', {}, tx('hist.title')),
    ...eyes,
    t.distance && h('p', { class: 'hint', 'data-testid': 'trend-distance' }, tx('hist.distance', { from: t.distance.from / 1000, to: t.distance.to / 1000 })),
    t.worse2 && refers && h('p', { class: `trend-flag${light === 'red' ? ' plain' : ''}`, 'data-testid': 'trend-flag', role: 'status' }, tx('hist.flag')),
  );
}

/** Cataract-style picture (when it applies) and the "other eye problems" disclosure, for the simulator panel. */
export function simExtras(p: Person, passLine: string, tested: EyeResult[], tx: Tx): (HTMLElement | false)[] {
  const worse = tested.reduce((a, b) => (b.logmar > a.logmar ? b : a));
  const cat = showCataractView(p, passLine);
  const { blur, ...veil } = cataractParams(worse.logmar);
  const pane = (markup: string, label: string, testId: string) => h('figure', { class: 'sim-pane', 'data-testid': testId }, svg(markup), h('figcaption', {}, label));
  return [
    cat &&
      h(
        'div',
        { 'data-testid': 'sim-cataract-box' },
        h('h3', {}, tx('sim.cataractTitle')),
        h('div', { class: 'sim-row', 'aria-hidden': 'true' }, pane(sceneSvg(blur, veil), tx('sim.cataract'), 'sim-cataract')),
        h('p', { class: 'hint' }, tx('sim.cataractNote')),
      ),
    h(
      'details',
      { class: 'sim-other', 'data-testid': 'sim-other' },
      h('summary', {}, tx('sim.otherTitle', { name: p.name })),
      h('div', { class: 'sim-row', 'aria-hidden': 'true' }, pane(otherSceneSvg('tunnel'), tx('sim.tunnel'), 'sim-tunnel'), pane(otherSceneSvg('blot'), tx('sim.blot'), 'sim-blot')),
      h('p', { class: 'hint' }, tx('sim.otherNote', { name: p.name })),
    ),
  ];
}

/** "For clinics" disclosure with the FHIR download. `save` writes the file (download helper from main.ts). */
export function clinicBox(p: Person, tx: Tx, save: (name: string, body: string, type: string) => void): HTMLElement {
  const file = `eye-record-${(p.at || new Date().toISOString()).slice(0, 10)}.json`;
  return h(
    'details',
    { class: 'clinic', 'data-testid': 'clinic' },
    h('summary', {}, tx('fhir.title')),
    h('p', { class: 'hint' }, tx('fhir.note')),
    h('button', { type: 'button', class: 'link', 'data-testid': 'fhir-download', onclick: () => save(file, JSON.stringify(fhirBundle(p), null, 2), 'application/fhir+json') }, tx('fhir.link')),
  );
}

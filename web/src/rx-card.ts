import { h } from './ui';
import type { CopyKey } from './i18n';
import { fmtRxEye, rxIsEmpty, type Rx } from './rx';
import { compareRx, compareWorn, estimateRx, fmtSphRange, type EyeEstimate, type RxEstimate } from './rx-estimate';
import type { Person } from './store';

type Tx = (key: CopyKey, vars?: Record<string, string | number>) => string;

/** Text of one SPH estimate, for the card cell and the change line. Null = no number (untested or "see a doctor"). */
function sphText(e: EyeEstimate, tx: Tx): string | null {
  const s = e.sph;
  if (s.kind === 'plano') return tx('rxc.plano');
  if (s.kind === 'range') return fmtSphRange(s, (v) => tx('rxc.more', { v }));
  return null;
}

/**
 * The result screen's "Estimated glasses card": R/L rows, SPH CYL AXIS ADD columns, like a printed slip.
 * `rx` (the saved old slip, phone only) adds the change line per eye. Not for urgent results (the caller checks).
 */
export function rxCard(p: Person, o: { tx: Tx; passLine: string; rx?: Rx; date: string; onWorn?: (worn: boolean) => void }): HTMLElement {
  const { tx } = o;
  const est: RxEstimate = estimateRx(p, o.passLine);
  const dash = '—';
  const row = (eye: 'right' | 'left') => {
    const e = est[eye];
    const label = h('th', { scope: 'row', class: 'rx-card-eye' }, tx(eye === 'right' ? 'rxc.r' : 'rxc.l'));
    // No reading add beside "see a doctor": nothing on that row may suggest glasses fix the eye.
    const add = h('td', { 'data-testid': `rxc-${eye}-add` }, e.sph.kind === 'none' || e.sph.kind === 'doctor' ? dash : (est.add ?? dash));
    if (e.sph.kind === 'doctor')
      return h('tr', { 'data-testid': `rxc-${eye}`, 'data-sph': 'doctor' }, label, h('td', { colspan: 3, class: 'rx-card-doctor', 'data-testid': `rxc-${eye}-sph` }, tx('rxc.doctor')), add);
    return h(
      'tr',
      { 'data-testid': `rxc-${eye}`, 'data-sph': e.sph.kind === 'range' ? e.sph.sign : e.sph.kind },
      label,
      h('td', { 'data-testid': `rxc-${eye}-sph`, class: 'rx-card-num' }, sphText(e, tx) ?? dash),
      h('td', { 'data-testid': `rxc-${eye}-cyl` }, e.cylPossible ? tx('rxc.possible') : dash),
      h('td', { 'data-testid': `rxc-${eye}-axis` }, dash),
      add,
    );
  };
  const signs = new Set([est.right.sph, est.left.sph].map((s) => (s.kind === 'range' ? s.sign : null)));
  const old = o.rx && !rxIsEmpty(o.rx) ? o.rx : null;
  const cmp = old ? compareRx(est, old) : null;
  const eyeName = (eye: 'right' | 'left') => tx(eye === 'right' ? 'eye.right' : 'eye.left');
  // With the old glasses on, the result is the blur left over on top of them; without, it is the whole power.
  const changeLines = !old || !cmp || p.rxWorn === undefined
    ? []
    : p.rxWorn
      ? (['right', 'left'] as const).flatMap((eye) => {
          const c = compareWorn(est[eye]);
          if (!c || old[eye].sph === null) return [];
          const text = c.change === 'works'
            ? tx('rxc.works', { eye: eyeName(eye), old: fmtRxEye(old[eye]) })
            : tx('rxc.wornWeak', { eye: eyeName(eye), old: fmtRxEye(old[eye]), by: fmtSphRange({ ...c.by, sign: 'unknown' }, (v) => tx('rxc.more', { v })).replace(/±/g, '') });
          return [h('li', { 'data-testid': `rxc-change-${eye}`, 'data-change': c.change }, text)];
        })
      : (['right', 'left'] as const).flatMap((eye) => {
          const c = cmp[eye];
          const now = sphText(est[eye], tx);
          if (!c || !now) return [];
          const what = tx(c.change === 'same' ? 'rxc.same' : c.change === 'stronger' ? 'rxc.stronger' : 'rxc.weaker');
          const text = tx('rxc.change', { eye: eyeName(eye), old: fmtRxEye(old[eye]), est: now, what });
          return [h('li', { 'data-testid': `rxc-change-${eye}`, 'data-change': c.change }, text)];
        });
  const wornBtn = (worn: boolean) =>
    h('button', { type: 'button', class: 'rx-card-worn-btn', 'aria-pressed': String(p.rxWorn === worn), 'data-testid': `rxc-worn-${worn ? 'yes' : 'no'}`, onclick: () => o.onWorn?.(worn) }, tx(worn ? 'rxc.wornYes' : 'rxc.wornNo'));
  return h(
    'section',
    { class: 'rx-card', 'data-testid': 'rx-card', 'aria-labelledby': 'rx-card-title' },
    h(
      'header',
      { class: 'rx-card-head' },
      h('h2', { id: 'rx-card-title' }, tx('rxc.title')),
      h('p', { class: 'rx-card-who' }, [p.name, p.age !== null ? String(p.age) : '', o.date].filter(Boolean).join(' · ')),
    ),
    h(
      'table',
      { class: 'rx-card-table' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, ''), ...(['rx.sph', 'rx.cyl', 'rx.axis', 'rx.addp'] as const).map((k) => h('th', { scope: 'col' }, tx(k))))),
      h('tbody', {}, row('right'), row('left')),
    ),
    signs.has('unknown') && h('p', { class: 'rx-card-foot' }, tx('rxc.unknown')),
    signs.has('plus') && h('p', { class: 'rx-card-foot' }, tx('rxc.plus')),
    h('p', { class: 'rx-card-foot' }, tx('rxc.how')),
    old &&
      cmp &&
      h(
        'div',
        { class: 'rx-card-change', 'data-testid': 'rx-change' },
        h('h3', {}, tx('rxc.changeTitle')),
        h('p', { class: 'rx-card-assume' }, tx('rxc.wornQ')),
        h('div', { class: 'rx-card-worn', role: 'group', 'aria-label': tx('rxc.wornQ') }, wornBtn(true), wornBtn(false)),
        changeLines.length > 0 && h('ul', {}, ...changeLines),
        cmp?.slipOld && h('p', { class: 'rx-card-foot', 'data-testid': 'rxc-slip-old' }, tx('rxc.slipOld')),
      ),
    h('p', { class: 'rx-card-disclaimer', 'data-testid': 'rx-card-disclaimer' }, tx('rxc.disclaimer')),
  );
}

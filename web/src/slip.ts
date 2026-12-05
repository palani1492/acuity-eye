/**
 * Printable referral slip: A5 (also fits A4), plain black on white. Headings are English for the clinic; the
 * sentences are in the person's chosen language, with the English next step added when that language is not English.
 * The QR code carries the existing share link (the #fragment travels in the QR only; no server stores anything).
 */
import { acuityAlt } from './optics';
import { encodeResult } from './report';
import { qrSvg } from './qr';
import { h, svg } from './ui';
import { FLAGS, type EyeResult, type Person } from './store';
import { eyePasses, nearPasses, pinholeHelps } from './verdict';

type Tx = (key: string, vars?: Record<string, string | number>) => string;

export interface SlipOpts {
  /** Text in the chosen language / in English. */
  tx: Tx;
  txEn: Tx;
  lang: string;
  passLine: string;
  light: string;
  /** Copy keys for the result headline and the next step, already chosen by the result screen. */
  headKey: string;
  nextKey: string;
  showWhere: boolean;
  appLink: string;
  dateText: string;
  brand: string;
}

/** The share link for the QR. Long results drop the optional extras first; null when even that cannot fit. */
export function qrLink(p: Person, base: string): { link: string; svg: string } | null {
  const full = `${base}#/r/${encodeResult(p)}`;
  const a = qrSvg(full);
  if (a) return { link: full, svg: a };
  const slimmer = `${base}#/r/${encodeResult({ ...p, colour: undefined, amsler: undefined, dial: undefined, duo: undefined })}`;
  const b = qrSvg(slimmer);
  return b ? { link: slimmer, svg: b } : null;
}

const eyeValue = (e?: EyeResult) => (e ? (e.line ? `${e.line} (${acuityAlt(e.line).split(' · ')[0]})` : '< 6/60') : '—');

export function slipElement(p: Person, o: SlipOpts): HTMLElement {
  const { tx, txEn } = o;
  const bi = o.lang !== 'en';
  const row = (label: string, ...kids: (Node | string)[]) => h('tr', {}, h('th', { scope: 'row' }, label), h('td', {}, ...kids));
  const eyeRow = (eye: 'right' | 'left') => {
    const e = p[eye];
    const words = !e ? '' : e.line === null ? tx('slip.eyeNone') : tx(eyePasses(e, o.passLine) ? 'slip.eyeOk' : 'slip.eyeLow', { line: o.passLine });
    const pin = !e || eyePasses(e, o.passLine) ? '' : e.pinhole ? tx(pinholeHelps(e) ? 'slip.pinBetter' : 'slip.pinSame') : tx('slip.pinNone');
    const pinLine = e?.pinhole ? ` ${eyeValue({ ...e.pinhole, trials: 0 })}` : '';
    return row(eye === 'right' ? 'Right eye' : 'Left eye', h('strong', {}, eyeValue(e)), e?.pinhole ? h('span', { class: 'slip-pin' }, ` · pinhole${pinLine}`) : '', words && h('div', {}, words), pin && h('div', {}, pin));
  };
  const near = p.near;
  const nearN = near ? (near.n ? `N${near.n}` : '< N24') : '';
  const flags = FLAGS.filter((k) => p.flags?.[k]);
  const qr = qrLink(p, o.appLink);
  const next = [h('p', { 'data-lang': o.lang }, tx(o.nextKey)), bi && h('p', { class: 'slip-en', lang: 'en' }, txEn(o.nextKey))];
  const where = o.showWhere ? [h('p', {}, tx('res.where')), bi && h('p', { class: 'slip-en', lang: 'en' }, txEn('res.where'))] : [];
  const root = h(
    'article',
    { class: 'slip', 'data-testid': 'slip', 'aria-label': 'Referral slip' },
    h('header', { class: 'slip-head' }, h('h1', {}, 'Eye screening slip'), bi && h('p', { class: 'slip-sub' }, tx('slip.title')), h('p', { class: 'slip-brand' }, `${o.brand} · ${o.appLink}`)),
    h('table', { class: 'slip-table' }, h('tbody', {}, row('Name', p.name), row('Age', p.age === null ? '—' : String(p.age)), row('Date', o.dateText), row('Test distance', `${p.distanceMm / 1000} m`), eyeRow('right'), eyeRow('left'), near && row('Reading (40 cm)', h('strong', {}, nearN), h('div', {}, tx(nearPasses(near.n) ? 'slip.readOk' : 'slip.readLow', { n: nearN }))), row('Warning signs', flags.length ? h('ul', {}, ...flags.map((k) => h('li', {}, tx(`slip.flag.${k}`), bi && h('span', { class: 'slip-en' }, ` / ${txEn(`slip.flag.${k}`)}`)))) : tx('slip.noFlags')))),
    h('section', { class: 'slip-next' }, h('h2', {}, 'What to do and where'), h('p', { class: 'slip-head-line' }, h('strong', {}, tx(o.headKey))), bi && h('p', { class: 'slip-en', lang: 'en' }, txEn(o.headKey)), ...next, ...where),
    h(
      'footer',
      { class: 'slip-foot' },
      qr
        ? h('div', { class: 'slip-qr', 'data-testid': 'slip-qr' }, svg(qr.svg.replace('aria-label="QR code"', `aria-label="${tx('slip.qrAlt').replace(/"/g, '')}"`)), h('p', {}, tx('slip.scan'), bi && h('span', { class: 'slip-en' }, ` ${txEn('slip.scan')}`)))
        : h('p', { class: 'slip-noqr' }, o.appLink),
      h('p', { class: 'slip-disc' }, h('strong', {}, 'Screening only, not a prescription.'), ' Self-reported screening done on a phone, not a clinical measurement.', bi && ` ${tx('common.disclaimer')}`),
    ),
  );
  return root;
}

/** Put the slip in the page (hidden on screen, the only thing printed). Replaces any earlier slip. */
export function mountSlip(el: HTMLElement): void {
  document.getElementById('slip-root')?.remove();
  document.body.append(h('div', { id: 'slip-root', 'data-testid': 'slip-root' }, el));
}
export function unmountSlip(): void {
  document.getElementById('slip-root')?.remove();
}

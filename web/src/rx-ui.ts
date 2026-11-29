import { h } from './ui';
import { t, type CopyKey } from './i18n';
import { getSettings } from './store';
import { langInfo } from './langs';
import { emptyRxEye, fmtDioptre, fmtRxEye, parseRx, steps, type Field, type ParsedRx, type Rx, type RxEye } from './rx';

const tx = (key: CopyKey, vars?: Record<string, string | number>) => t(key, getSettings().lang, vars);

type EyeKey = 'right' | 'left';
type FieldKey = keyof RxEye;

const OPTIONS: Record<FieldKey, number[]> = {
  sph: steps(-20, 20),
  cyl: steps(-20, 20),
  axis: Array.from({ length: 181 }, (_, i) => i),
  add: steps(0.75, 3.5),
};
const PD_OPTIONS = steps(50, 80, 0.5);

/** One line for the result screen: "Glasses on file: R -1.25 / -0.50 x 180, L ... (14 Mar 2025)". */
export function rxLine(rx: Rx): string {
  const date = rx.date ? ` (${new Date(`${rx.date}T00:00:00Z`).toLocaleDateString(langInfo(getSettings().lang).bcp47, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })})` : '';
  return tx('rx.onfile', { right: fmtRxEye(rx.right), left: fmtRxEye(rx.left), date });
}

function picker(testid: string, label: string, values: number[], current: number | null, fmt: (v: number) => string, flag?: 'missing' | 'check'): HTMLSelectElement {
  const sel = h('select', { 'data-testid': testid, 'aria-label': label });
  sel.append(h('option', { value: '' }, '—'));
  for (const v of values) sel.append(h('option', { value: String(v) }, fmt(v)));
  sel.value = current === null ? '' : String(current);
  if (flag) sel.dataset.flag = flag;
  const sync = () => {
    sel.classList.toggle('rx-missing', sel.value === '' && sel.dataset.flag === 'missing');
    sel.classList.toggle('rx-check', sel.value !== '' && sel.dataset.flag === 'check');
  };
  sel.addEventListener('change', () => {
    delete sel.dataset.flag; // the person has looked at it
    sync();
  });
  sync();
  return sel;
}
const num = (sel: HTMLSelectElement): number | null => (sel.value === '' ? null : Number(sel.value));

/**
 * The review form for a glasses prescription (preview). Photo is optional: the person can type it in with no photo.
 * The photo is read on the phone (ocr.ts is loaded only when a photo is chosen) and is never stored or sent.
 */
export function rxPanel(o: { initial?: Rx; onSave: (rx: Rx) => void; onCancel: () => void }): HTMLElement {
  const initial = o.initial;
  const status = h('p', { class: 'hint', 'aria-live': 'polite', 'data-testid': 'rx-status' });
  const thumb = h('img', { class: 'rx-thumb', alt: tx('rx.photoAlt'), hidden: true, 'data-testid': 'rx-thumb' });
  let thumbUrl = '';

  const eyes: Record<EyeKey, Record<FieldKey, HTMLSelectElement>> = { right: {} as never, left: {} as never };
  const fmt: Record<FieldKey, (v: number) => string> = { sph: fmtDioptre, cyl: fmtDioptre, axis: (v) => `${v}°`, add: fmtDioptre };
  const pd = picker('rx-pd', tx('rx.pd'), PD_OPTIONS, initial?.pd ?? null, (v) => String(v));
  const date = h('input', { type: 'date', 'data-testid': 'rx-date', 'aria-label': tx('rx.date'), value: initial?.date ?? '' });
  const dateFlag = () => date.classList.toggle('rx-missing', date.dataset.flag === 'missing' && date.value === '');
  date.addEventListener('input', () => ((date.dataset.flag = ''), dateFlag()));

  const row = (eye: EyeKey) => {
    const e = initial?.[eye] ?? emptyRxEye();
    const cells = (['sph', 'cyl', 'axis', 'add'] as const).map((k) => {
      const sel = picker(`rx-${eye}-${k}`, `${tx(eye === 'right' ? 'eye.right' : 'eye.left')} ${tx(`rx.${k === 'add' ? 'addp' : k}` as CopyKey)}`, OPTIONS[k], e[k], fmt[k]);
      eyes[eye][k] = sel;
      return h('label', { class: 'rx-cell' }, h('span', {}, tx(`rx.${k === 'add' ? 'addp' : k}` as CopyKey)), sel);
    });
    return h('fieldset', { class: 'rx-eye', 'data-testid': `rx-${eye}` }, h('legend', {}, tx(eye === 'right' ? 'eye.right' : 'eye.left')), ...cells);
  };

  /** Fill the form from OCR results: empty = highlighted, unsure (< 0.7) = marked to look at twice. */
  const apply = (p: ParsedRx) => {
    const flag = (f: Field | null) => (f ? (f.confidence < 0.7 ? 'check' : undefined) : 'missing');
    for (const eye of ['right', 'left'] as const)
      for (const k of ['sph', 'cyl', 'axis', 'add'] as const) {
        const f = p[eye][k];
        const sel = eyes[eye][k];
        sel.value = f ? String(f.value) : '';
        // A missing CYL or AXIS or ADD is normal for many slips, but the person still has to look.
        const fl = flag(f);
        if (fl) sel.dataset.flag = fl;
        else delete sel.dataset.flag;
        sel.classList.toggle('rx-missing', fl === 'missing');
        sel.classList.toggle('rx-check', fl === 'check');
      }
    pd.value = p.pd ? String(p.pd.value) : '';
    pd.dataset.flag = p.pd ? '' : 'missing';
    pd.classList.toggle('rx-missing', !p.pd);
    date.value = p.date?.value ?? '';
    date.dataset.flag = p.date ? '' : 'missing';
    dateFlag();
  };

  const file = h('input', { type: 'file', accept: 'image/*', capture: 'environment', 'data-testid': 'rx-file', class: 'rx-file' });
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    if (thumbUrl) URL.revokeObjectURL(thumbUrl);
    thumbUrl = URL.createObjectURL(f);
    thumb.src = thumbUrl;
    thumb.hidden = false;
    status.textContent = tx('rx.reading', { pct: 0 });
    try {
      const { readText } = await import('./ocr');
      const text = await readText(f, (p) => (status.textContent = tx('rx.reading', { pct: Math.round(p * 100) })));
      const parsed = parseRx(text);
      const found = (['right', 'left'] as const).some((e) => parsed[e].sph || parsed[e].cyl);
      apply(parsed);
      status.textContent = found ? tx('rx.found') : tx('rx.nothing');
      status.dataset.state = found ? 'found' : 'nothing';
    } catch {
      status.textContent = tx('rx.fail');
      status.dataset.state = 'fail';
    }
  });

  const read = (): Rx => {
    const eye = (k: EyeKey): RxEye => ({ sph: num(eyes[k].sph), cyl: num(eyes[k].cyl), axis: num(eyes[k].axis), add: num(eyes[k].add) });
    return { right: eye('right'), left: eye('left'), pd: num(pd), date: date.value || null, at: new Date().toISOString() };
  };
  const close = () => {
    if (thumbUrl) URL.revokeObjectURL(thumbUrl);
  };

  return h(
    'section',
    { class: 'rx-panel', 'data-testid': 'rx-panel' },
    h('h2', {}, tx('rx.title')),
    h('p', { class: 'warn', 'data-testid': 'rx-preview' }, tx('rx.preview')),
    h('p', { class: 'hint' }, tx('rx.privacy')),
    h('label', { class: 'secondary rx-photo-btn' }, tx('rx.photo'), file),
    status,
    h(
      'div',
      { class: 'rx-body' },
      thumb,
      h(
        'div',
        { class: 'rx-form' },
        row('right'),
        row('left'),
        h('div', { class: 'rx-meta' }, h('label', { class: 'rx-cell' }, h('span', {}, tx('rx.pd')), pd), h('label', { class: 'rx-cell' }, h('span', {}, tx('rx.date')), date)),
      ),
    ),
    h(
      'div',
      { class: 'share-row' },
      h('button', { class: 'primary', type: 'button', 'data-testid': 'rx-save', onclick: () => (close(), o.onSave(read())) }, tx('rx.save')),
      h('button', { class: 'secondary', type: 'button', 'data-testid': 'rx-cancel', onclick: () => (close(), o.onCancel()) }, tx('rx.cancel')),
    ),
  );
}

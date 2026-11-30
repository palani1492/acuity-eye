import { h } from './ui';
import type { CopyKey } from './i18n';
import { rxIsEmpty, type Rx, type RxEye } from './rx';
import { compareRx, compareWorn, estimateRx, type EyeEstimate, type RxEstimate, type SphEstimate } from './rx-estimate';
import type { Person } from './store';

type Tx = (key: CopyKey, vars?: Record<string, string | number>) => string;
type Eye = 'right' | 'left';
const EYES: readonly Eye[] = ['right', 'left'];
const DASH = '—';
const MINUS = '−'; // a real minus sign: a hyphen is easy to miss on a slip

/** "−1.25", "+0.50", "0.25" (sign unknown), "0.00". */
export function dioptre(v: number, sign: 'minus' | 'plus' | 'unknown' | 'auto' = 'auto'): string {
  const n = Math.abs(v).toFixed(2);
  if (v === 0) return '0.00';
  const s = sign === 'auto' ? (v < 0 ? 'minus' : 'plus') : sign;
  return s === 'minus' ? `${MINUS}${n}` : s === 'plus' ? `+${n}` : n;
}

/** SPH cell text: "−1.25 to −1.75", "0.25 to 0.75" (sign unknown), "2.75 or more", "plano". Null = no number. */
export function sphText(s: SphEstimate, tx: Tx): string | null {
  if (s.kind === 'plano') return tx('rxc.plano');
  if (s.kind !== 'range') return null;
  const n = (v: number) => dioptre(v, s.sign);
  if (s.hi === null) return tx('rxc.more', { v: n(s.lo) });
  return tx('rxc.range', { lo: s.lo === 0 ? '0.00' : n(s.lo), hi: n(s.hi) });
}

/** The old slip's distance part, no reading add: "−0.75", "−1.25 / −0.50 × 180", "plano". */
function oldText(e: RxEye, tx: Tx): string {
  if (e.sph === null && e.cyl === null) return DASH;
  const sph = e.sph === null ? DASH : e.sph === 0 && !e.cyl ? tx('rxc.plano') : dioptre(e.sph);
  const cyl = e.cyl ? ` / ${dioptre(e.cyl)}${e.axis !== null ? ` × ${e.axis}` : ''}` : '';
  return `${sph}${cyl}`;
}

type Change = 'same' | 'stronger' | 'weaker' | 'works';
interface CmpRow {
  eye: Eye | 'add';
  label: string;
  old: string;
  now: string;
  change: Change;
  verdict: string;
}

/** Everything the card shows, once: the page and the saved image draw from the same model. */
export interface RxCardModel {
  brand: string;
  title: string;
  who: [string, string][];
  head: string[];
  rows: { eye: Eye; label: string; doctor: string | null; sph: string; sub: string | null; cyl: string; axis: string; add: string; sphKind: string }[];
  notes: string[];
  cmp: null | { title: string; question: string; worn: boolean | undefined; head: string[]; rows: CmpRow[]; slipOld: string | null };
  disclaimer: string;
  footer: string;
}

export function rxCardModel(p: Person, o: { tx: Tx; passLine: string; rx?: Rx; date: string }): RxCardModel {
  const { tx } = o;
  const est: RxEstimate = estimateRx(p, o.passLine);
  const eyeName = (eye: Eye) => tx(eye === 'right' ? 'eye.right' : 'eye.left');
  const rows = EYES.map((eye) => {
    const e: EyeEstimate = est[eye];
    const doctor = e.sph.kind === 'doctor' ? tx('rxc.doctor') : null;
    return {
      eye,
      label: tx(eye === 'right' ? 'rxc.r' : 'rxc.l'),
      doctor,
      sph: sphText(e.sph, tx) ?? DASH,
      sub: e.sph.kind === 'range' && e.sph.sign === 'unknown' ? tx('rxc.signNote') : null,
      cyl: e.cylPossible ? tx('rxc.possible') : DASH,
      axis: DASH,
      // No reading add beside "see a doctor": nothing on that row may suggest glasses fix the eye.
      add: e.sph.kind === 'none' || e.sph.kind === 'doctor' ? DASH : (est.add?.replace('-', MINUS) ?? DASH),
      sphKind: e.sph.kind === 'range' ? e.sph.sign : e.sph.kind,
    };
  });
  const signs = new Set([est.right.sph, est.left.sph].map((s) => (s.kind === 'range' ? s.sign : null)));
  const notes = [signs.has('unknown') && tx('rxc.unknown'), signs.has('plus') && tx('rxc.plus'), tx('rxc.how')].filter((x): x is string => !!x);

  const old = o.rx && !rxIsEmpty(o.rx) ? o.rx : null;
  const cmpRaw = old ? compareRx(est, old) : null;
  let cmp: RxCardModel['cmp'] = null;
  if (old && cmpRaw) {
    const worn = p.rxWorn;
    const verdictOf = (c: Change) =>
      tx(c === 'same' ? 'rxc.badgeSame' : c === 'stronger' ? 'rxc.badgeStronger' : c === 'weaker' ? 'rxc.badgeWeaker' : 'rxc.clear');
    // With the old glasses on, the result is the blur left over on top of them; without, it is the whole power.
    const cmpRows: CmpRow[] =
      worn === undefined
        ? []
        : worn
          ? EYES.flatMap((eye) => {
              const c = compareWorn(est[eye]);
              if (!c || old[eye].sph === null) return [];
              const verdict = c.change === 'works' ? tx('rxc.clear') : tx('rxc.needs', { by: sphText({ ...c.by, sign: 'unknown' }, tx) ?? '' });
              return [{ eye, label: eyeName(eye), old: oldText(old[eye], tx), now: '', change: c.change, verdict }];
            })
          : EYES.flatMap((eye) => {
              const c = cmpRaw[eye];
              const now = sphText(est[eye].sph, tx);
              if (!c || !now) return [];
              return [{ eye, label: eyeName(eye), old: oldText(old[eye], tx), now, change: c.change, verdict: verdictOf(c.change) }];
            });
    // Reading add, old vs suggested, when both exist (glasses-off comparison only: an add is not "left over").
    const oldAdd = old.right.add ?? old.left.add;
    if (worn === false && oldAdd && est.add) {
      const now = Number(est.add);
      const change: Change = Math.abs(now - oldAdd) < 0.13 ? 'same' : now > oldAdd ? 'stronger' : 'weaker';
      cmpRows.push({ eye: 'add', label: tx('rxc.addRow'), old: dioptre(oldAdd), now: dioptre(now), change, verdict: verdictOf(change) });
    }
    cmp = {
      title: tx('rxc.changeTitle'),
      question: tx('rxc.wornQ'),
      worn,
      head: worn ? [tx('rxc.colEye'), tx('rxc.colOld'), tx('rxc.colWorn')] : [tx('rxc.colEye'), tx('rxc.colOld'), tx('rxc.colNow'), tx('rxc.colChange')],
      rows: cmpRows,
      slipOld: cmpRaw.slipOld ? tx('rxc.slipOld') : null,
    };
  }
  return {
    brand: tx('rxc.brand'),
    title: tx('rxc.title'),
    who: [
      [tx('rxc.name'), p.name || DASH],
      [tx('rxc.age'), p.age !== null && p.age !== undefined ? String(p.age) : DASH],
      [tx('rxc.date'), o.date],
    ],
    head: ['', tx('rx.sph'), tx('rx.cyl'), tx('rx.axis'), tx('rx.addp')],
    rows,
    notes,
    cmp,
    disclaimer: tx('rxc.disclaimer'),
    footer: 'acuity-eye.vercel.app',
  };
}

const DOCTOR_IMG = '/img/doctor-256.webp';

/**
 * The result screen's "Estimated glasses card", laid out like a printed slip: clinic header, patient line,
 * R/L × SPH CYL AXIS ADD, then (with a saved old slip) a plain old-vs-today table. Save as image, share, or print.
 * Not for urgent results (the caller checks).
 */
export function rxCard(p: Person, o: { tx: Tx; passLine: string; rx?: Rx; date: string; onWorn?: (worn: boolean) => void }): HTMLElement {
  const { tx } = o;
  const m = rxCardModel(p, o);
  const row = (r: RxCardModel['rows'][number]) => {
    const label = h('th', { scope: 'row', class: 'rx-card-eye' }, r.label);
    const add = h('td', { 'data-testid': `rxc-${r.eye}-add` }, r.add);
    if (r.doctor)
      return h('tr', { 'data-testid': `rxc-${r.eye}`, 'data-sph': 'doctor' }, label, h('td', { colspan: 3, class: 'rx-card-doctor', 'data-testid': `rxc-${r.eye}-sph` }, r.doctor), add);
    return h(
      'tr',
      { 'data-testid': `rxc-${r.eye}`, 'data-sph': r.sphKind },
      label,
      h('td', { class: 'rx-card-num' }, h('span', { 'data-testid': `rxc-${r.eye}-sph` }, r.sph), r.sub && h('small', { class: 'rx-card-sub' }, r.sub)),
      h('td', { 'data-testid': `rxc-${r.eye}-cyl` }, r.cyl),
      h('td', { 'data-testid': `rxc-${r.eye}-axis` }, r.axis),
      add,
    );
  };
  const wornBtn = (worn: boolean) =>
    h('button', { type: 'button', class: 'rx-card-worn-btn', 'aria-pressed': String(p.rxWorn === worn), 'data-testid': `rxc-worn-${worn ? 'yes' : 'no'}`, onclick: () => o.onWorn?.(worn) }, tx(worn ? 'rxc.wornYes' : 'rxc.wornNo'));
  const cmpTable = (c: NonNullable<RxCardModel['cmp']>) =>
    h(
      'table',
      { class: 'rx-cmp', 'data-testid': 'rx-cmp' },
      h('thead', {}, h('tr', {}, ...c.head.map((t) => h('th', { scope: 'col' }, t)))),
      h(
        'tbody',
        {},
        ...c.rows.map((r) =>
          h(
            'tr',
            { 'data-testid': `rxc-change-${r.eye}`, 'data-change': r.change },
            h('th', { scope: 'row' }, r.label),
            h('td', { class: 'rx-cmp-num', 'data-label': c.head[1] }, r.old),
            !c.worn && h('td', { class: 'rx-cmp-num', 'data-label': c.head[2] }, r.now),
            h('td', { class: 'rx-cmp-verdict' }, h('span', { class: 'rx-badge', 'data-change': r.change }, r.verdict)),
          ),
        ),
      ),
    );
  const status = h('p', { class: 'rx-card-status', role: 'status', 'aria-live': 'polite' });
  const card = h(
    'section',
    { class: 'rx-card', 'data-testid': 'rx-card', 'aria-labelledby': 'rx-card-title' },
    h(
      'header',
      { class: 'rx-card-head' },
      h('img', { class: 'rx-card-logo', src: DOCTOR_IMG, alt: '', width: 44, height: 44, decoding: 'async', loading: 'lazy' }),
      h('div', { class: 'rx-card-brand' }, h('p', { class: 'rx-card-kicker' }, m.brand), h('h2', { id: 'rx-card-title' }, m.title)),
      h('span', { class: 'rx-card-rx', 'aria-hidden': 'true' }, '℞'),
    ),
    h('dl', { class: 'rx-card-who' }, ...m.who.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
    h(
      'table',
      { class: 'rx-card-table' },
      h('thead', {}, h('tr', {}, ...m.head.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...m.rows.map(row)),
    ),
    ...m.notes.map((t) => h('p', { class: 'rx-card-foot' }, t)),
    m.cmp &&
      h(
        'div',
        { class: 'rx-card-change', 'data-testid': 'rx-change' },
        h('h3', {}, m.cmp.title),
        h('p', { class: 'rx-card-assume' }, m.cmp.question),
        h('div', { class: 'rx-card-worn', role: 'group', 'aria-label': m.cmp.question }, wornBtn(true), wornBtn(false)),
        m.cmp.rows.length > 0 && cmpTable(m.cmp),
        m.cmp.slipOld && h('p', { class: 'rx-card-foot', 'data-testid': 'rxc-slip-old' }, m.cmp.slipOld),
      ),
    h('p', { class: 'rx-card-disclaimer', 'data-testid': 'rx-card-disclaimer' }, m.disclaimer),
    h(
      'div',
      { class: 'rx-card-actions' },
      h(
        'button',
        {
          type: 'button',
          class: 'secondary',
          'data-testid': 'rxc-save',
          onclick: async () => {
            status.textContent = '';
            const ok = await saveCardImage(m, fileName(p, o.date));
            status.textContent = tx(ok ? 'rxc.saved' : 'rxc.saveFail');
          },
        },
        tx('rxc.save'),
      ),
      h('button', { type: 'button', class: 'secondary', 'data-testid': 'rxc-print', onclick: () => printCard(card) }, tx('rxc.print')),
    ),
    status,
  );
  return card;
}

function fileName(p: Person, date: string): string {
  const safe = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  return `glasses-card-${safe(p.name || 'eye-check')}-${safe(date)}.png`;
}

/** Print just this card (or save it as a PDF from the print dialog). */
function printCard(card: HTMLElement) {
  document.getElementById('rx-print-root')?.remove();
  const root = h('div', { id: 'rx-print-root' }, card.cloneNode(true) as HTMLElement);
  document.body.append(root);
  document.documentElement.classList.add('print-rx');
  const done = () => {
    document.documentElement.classList.remove('print-rx');
    root.remove();
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
  // Browsers that print synchronously have already fired afterprint; the ones that don't will.
  setTimeout(() => {
    if (!window.matchMedia?.('print').matches) done();
  }, 1000);
}

/** Draw the card to a PNG and hand it to the phone's share sheet (WhatsApp, Photos) or download it. */
async function saveCardImage(m: RxCardModel, name: string): Promise<boolean> {
  try {
    const blob = await drawCard(m);
    if (!blob) return false;
    const file = new File([blob], name, { type: 'image/png' });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.share && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: m.title });
        return true;
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return true; // the person closed the sheet
      }
    }
    const a = h('a', { href: URL.createObjectURL(blob), download: name });
    document.body.append(a);
    a.click();
    setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 1000);
    return true;
  } catch {
    return false;
  }
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
    setTimeout(() => resolve(null), 2500);
  });
}

const C = { ink: '#1f2a4a', muted: '#5b6479', line: '#d9d2c3', paper: '#fffdf8', band: '#1f2a4a', gold: '#b8862b', red: '#b3261e', green: '#1e6b3a', amber: '#8a5a00' };
const FONT = 'system-ui, -apple-system, "Segoe UI", "Noto Sans", "Noto Sans Tamil", "Noto Sans Devanagari", "Noto Sans Kannada", sans-serif';

/** Width 1080 px; height follows the content. */
export async function drawCard(m: RxCardModel): Promise<Blob | null> {
  const W = 1080;
  const P = 56;
  const logo = await loadImg(DOCTOR_IMG);
  // Two passes: measure the height, then draw.
  const pass = (ctx: CanvasRenderingContext2D, draw: boolean): number => {
    let y = 0;
    const font = (px: number, weight = 400) => (ctx.font = `${weight} ${px}px ${FONT}`);
    const wrap = (text: string, x: number, maxW: number, px: number, lh: number, color: string, weight = 400): number => {
      font(px, weight);
      const words = text.split(/\s+/);
      let line = '';
      let lines = 0;
      for (const w of words) {
        const t = line ? `${line} ${w}` : w;
        if (ctx.measureText(t).width > maxW && line) {
          if (draw) (ctx.fillStyle = color), ctx.fillText(line, x, y + lines * lh);
          lines++;
          line = w;
        } else line = t;
      }
      if (line) {
        if (draw) (ctx.fillStyle = color), ctx.fillText(line, x, y + lines * lh);
        lines++;
      }
      return lines * lh;
    };
    // Header band.
    const bandH = 150;
    if (draw) {
      ctx.fillStyle = C.paper;
      ctx.fillRect(0, 0, W, ctx.canvas.height);
      ctx.fillStyle = C.band;
      ctx.fillRect(0, 0, W, bandH);
      ctx.fillStyle = C.gold;
      ctx.fillRect(0, bandH, W, 6);
      if (logo) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(P + 46, bandH / 2, 46, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(logo, P, bandH / 2 - 46, 92, 92);
        ctx.restore();
      }
      ctx.textBaseline = 'alphabetic';
      font(26, 600);
      ctx.fillStyle = '#e9d8b0';
      ctx.fillText(m.brand.toUpperCase(), P + 120, 62);
      font(44, 700);
      ctx.fillStyle = '#fff';
      ctx.fillText(m.title, P + 120, 112);
      font(96, 400);
      ctx.fillStyle = C.gold;
      ctx.textAlign = 'right';
      ctx.fillText('℞', W - P, 112);
      ctx.textAlign = 'left';
    }
    y = bandH + 70;
    // Patient line.
    const colW = (W - 2 * P) / m.who.length;
    m.who.forEach(([k, v], i) => {
      if (!draw) return;
      font(22, 600);
      ctx.fillStyle = C.muted;
      ctx.fillText(k.toUpperCase(), P + i * colW, y - 30);
      font(32, 600);
      ctx.fillStyle = C.ink;
      ctx.fillText(v, P + i * colW, y + 8);
    });
    y += 40;
    // Table.
    const cols = [110, 380, 170, 140, W - 2 * P - 110 - 380 - 170 - 140];
    const xs = cols.map((_, i) => P + cols.slice(0, i).reduce((a, b) => a + b, 0));
    const headH = 56;
    const rowH = 96;
    if (draw) {
      ctx.strokeStyle = C.line;
      ctx.lineWidth = 2;
      ctx.strokeRect(P, y, W - 2 * P, headH + rowH * m.rows.length);
      ctx.fillStyle = '#f4efe4';
      ctx.fillRect(P + 1, y + 1, W - 2 * P - 2, headH - 2);
      m.head.forEach((t, i) => {
        font(24, 700);
        ctx.fillStyle = C.muted;
        ctx.textAlign = 'center';
        ctx.fillText(t, xs[i] + cols[i] / 2, y + 37);
      });
      m.rows.forEach((r, ri) => {
        const ry = y + headH + ri * rowH;
        ctx.beginPath();
        ctx.moveTo(P, ry);
        ctx.lineTo(W - P, ry);
        ctx.stroke();
        font(40, 800);
        ctx.fillStyle = C.ink;
        ctx.fillText(r.label, xs[0] + cols[0] / 2, ry + 62);
        if (r.doctor) {
          font(26, 700);
          ctx.fillStyle = C.red;
          ctx.fillText(r.doctor, xs[1] + (cols[1] + cols[2] + cols[3]) / 2, ry + 58, cols[1] + cols[2] + cols[3] - 20);
        } else {
          font(34, 700);
          ctx.fillStyle = C.ink;
          ctx.fillText(r.sph, xs[1] + cols[1] / 2, ry + (r.sub ? 50 : 60), cols[1] - 16);
          if (r.sub) {
            font(20, 500);
            ctx.fillStyle = C.muted;
            ctx.fillText(r.sub, xs[1] + cols[1] / 2, ry + 80, cols[1] - 16);
          }
          font(28, 600);
          ctx.fillStyle = C.ink;
          ctx.fillText(r.cyl, xs[2] + cols[2] / 2, ry + 60, cols[2] - 12);
          ctx.fillText(r.axis, xs[3] + cols[3] / 2, ry + 60);
        }
        font(32, 700);
        ctx.fillStyle = C.ink;
        ctx.fillText(r.add, xs[4] + cols[4] / 2, ry + 60);
      });
      for (let i = 1; i < cols.length; i++) {
        ctx.beginPath();
        ctx.moveTo(xs[i], y);
        ctx.lineTo(xs[i], y + headH + rowH * m.rows.length);
        ctx.stroke();
      }
      ctx.textAlign = 'left';
    }
    y += headH + rowH * m.rows.length + 44;
    for (const n of m.notes) y += wrap(n, P, W - 2 * P, 24, 34, C.muted) + 8;
    // Comparison.
    if (m.cmp && m.cmp.rows.length) {
      y += 24;
      y += wrap(m.cmp.title, P, W - 2 * P, 30, 40, C.ink, 700) + 8;
      const n = m.cmp.head.length;
      const cw = (W - 2 * P) / n;
      const lh = 60;
      if (draw) {
        m.cmp.head.forEach((t, i) => {
          font(22, 700);
          ctx.fillStyle = C.muted;
          ctx.fillText(t.toUpperCase(), P + i * cw, y, cw - 12);
        });
      }
      y += 20;
      for (const r of m.cmp.rows) {
        if (draw) {
          ctx.strokeStyle = C.line;
          ctx.beginPath();
          ctx.moveTo(P, y);
          ctx.lineTo(W - P, y);
          ctx.stroke();
          const cells = m.cmp.worn ? [r.label, r.old, r.verdict] : [r.label, r.old, r.now, r.verdict];
          cells.forEach((t, i) => {
            const last = i === cells.length - 1;
            font(last ? 26 : 28, last || i === 0 ? 700 : 600);
            ctx.fillStyle = last ? (r.change === 'stronger' ? C.amber : r.change === 'weaker' ? C.amber : C.green) : C.ink;
            ctx.fillText(t, P + i * cw, y + 42, cw - 12);
          });
        }
        y += lh;
      }
      y += 8;
    }
    // Disclaimer stamp and footer.
    y += 30;
    if (draw) {
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(P, y - 34);
      ctx.lineTo(W - P, y - 34);
      ctx.stroke();
    }
    y += wrap(m.disclaimer, P, W - 2 * P, 26, 36, C.ink, 700) + 20;
    if (draw) {
      font(22, 500);
      ctx.fillStyle = C.muted;
      ctx.fillText(m.footer, P, y + 10);
    }
    return y + 50;
  };
  const probe = document.createElement('canvas').getContext('2d');
  if (!probe) return null;
  const H = Math.ceil(pass(probe, false));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  pass(ctx, true);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}

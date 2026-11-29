// Agreement of the app against a clinic chart (Bland-Altman), plain Node, no dependencies.
//
//   npm run agreement -- eval/agreement-example.csv [--out plot.svg]
//
// CSV columns: id, eye, chart_logmar, app_logmar[, repeat_logmar]. Lines starting with # and blank lines are ignored.
// Difference = app - chart. Prints bias, SD of differences, 95% limits of agreement (bias +/- 1.96 SD), the share of
// eyes within +/-0.1 and +/-0.2 logMAR, and, when repeat_logmar is present, the test-retest coefficient of
// repeatability (1.96 x SD of repeat - app differences). Writes a Bland-Altman SVG next to the CSV.
// Note: two eyes of one person are not independent; the limits are a little too narrow if both eyes are included.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function parseCsv(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  if (!lines.length) throw new Error('empty CSV');
  const head = lines[0].split(',').map((s) => s.trim().toLowerCase());
  for (const c of ['id', 'eye', 'chart_logmar', 'app_logmar']) if (!head.includes(c)) throw new Error(`missing column: ${c}`);
  const col = (c) => head.indexOf(c);
  const rows = [];
  for (const [i, line] of lines.slice(1).entries()) {
    const f = line.split(',').map((s) => s.trim());
    const chart = Number(f[col('chart_logmar')]);
    const app = Number(f[col('app_logmar')]);
    if (!Number.isFinite(chart) || !Number.isFinite(app)) throw new Error(`row ${i + 2}: chart_logmar and app_logmar must be numbers`);
    const rc = col('repeat_logmar');
    const rep = rc >= 0 && f[rc] !== undefined && f[rc] !== '' ? Number(f[rc]) : null;
    if (rep !== null && !Number.isFinite(rep)) throw new Error(`row ${i + 2}: repeat_logmar is not a number`);
    rows.push({ id: f[col('id')], eye: f[col('eye')], chart, app, repeat: rep });
  }
  return rows;
}

const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const sd = (a) => (a.length < 2 ? NaN : Math.sqrt(a.reduce((s, x) => s + (x - mean(a)) ** 2, 0) / (a.length - 1)));
const EPS = 1e-9; // 0.1 logMAR steps are not exact in floating point

export function agreement(rows) {
  const diffs = rows.map((r) => r.app - r.chart);
  const bias = mean(diffs);
  const s = sd(diffs);
  const within = (t) => (100 * diffs.filter((d) => Math.abs(d) <= t + EPS).length) / diffs.length;
  const out = { n: rows.length, bias, sd: s, loaLow: bias - 1.96 * s, loaHigh: bias + 1.96 * s, within01: within(0.1), within02: within(0.2), repeat: null };
  const rr = rows.filter((r) => r.repeat !== null);
  if (rr.length >= 2) {
    const rd = rr.map((r) => r.repeat - r.app);
    out.repeat = { n: rr.length, meanDiff: mean(rd), sd: sd(rd), cor: 1.96 * sd(rd) };
  }
  return out;
}

/** Bland-Altman plot: x = mean of chart and app, y = app - chart, with bias and limit lines. */
export function blandAltmanSvg(rows, a) {
  const W = 640;
  const H = 420;
  const m = { l: 60, r: 20, t: 30, b: 50 };
  const xs = rows.map((r) => (r.app + r.chart) / 2);
  const ys = rows.map((r) => r.app - r.chart);
  const xmin = Math.min(-0.1, ...xs) - 0.05;
  const xmax = Math.max(1.0, ...xs) + 0.05;
  const ym = Math.max(0.4, Math.ceil(Math.max(...ys.map(Math.abs), Math.abs(a.loaLow), Math.abs(a.loaHigh)) * 10) / 10 + 0.1);
  const X = (v) => m.l + ((v - xmin) / (xmax - xmin)) * (W - m.l - m.r);
  const Y = (v) => H - m.b - ((v + ym) / (2 * ym)) * (H - m.t - m.b);
  const f = (v) => v.toFixed(1);
  const line = (v, label, dash, color) =>
    `<line x1="${m.l}" x2="${W - m.r}" y1="${f(Y(v))}" y2="${f(Y(v))}" stroke="${color}" stroke-width="1.5"${dash ? ' stroke-dasharray="6 4"' : ''}/>` +
    `<text x="${W - m.r - 4}" y="${f(Y(v) - 5)}" text-anchor="end" font-size="11" fill="${color}">${label} ${v.toFixed(2)}</text>`;
  const dots = rows.map((r, i) => `<circle cx="${f(X(xs[i]))}" cy="${f(Y(ys[i]))}" r="3.5" fill="#1d3b33" fill-opacity="0.6"/>`).join('');
  const ticks = [];
  for (let v = Math.ceil(xmin * 5) / 5; v <= xmax; v += 0.2) ticks.push(`<text x="${f(X(v))}" y="${H - m.b + 16}" text-anchor="middle" font-size="11" fill="#555">${v.toFixed(1)}</text>`);
  for (let v = -Math.floor(ym * 5) / 5; v <= ym + 1e-9; v += 0.2) ticks.push(`<text x="${m.l - 8}" y="${f(Y(v) + 4)}" text-anchor="end" font-size="11" fill="#555">${v.toFixed(1)}</text>`);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="system-ui, sans-serif">` +
    `<rect width="${W}" height="${H}" fill="#fff"/>` +
    `<text x="${W / 2}" y="18" text-anchor="middle" font-size="14" font-weight="600">Bland-Altman: app vs chart (n=${a.n})</text>` +
    `<rect x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}" fill="none" stroke="#ccc"/>` +
    line(0, 'zero', false, '#bbb') +
    line(a.bias, 'bias', false, '#1d3b33') +
    line(a.loaHigh, 'upper 95%', true, '#9a5b00') +
    line(a.loaLow, 'lower 95%', true, '#9a5b00') +
    dots +
    ticks.join('') +
    `<text x="${W / 2}" y="${H - 10}" text-anchor="middle" font-size="12">Mean of chart and app (logMAR)</text>` +
    `<text transform="translate(16 ${H / 2}) rotate(-90)" text-anchor="middle" font-size="12">App minus chart (logMAR)</text>` +
    `</svg>\n`
  );
}

export function report(a) {
  const p = (x, d = 3) => (Number.isFinite(x) ? x.toFixed(d) : 'n/a');
  const lines = [
    `Eyes compared:           ${a.n}`,
    `Bias (app - chart):      ${p(a.bias)} logMAR`,
    `SD of differences:       ${p(a.sd)} logMAR`,
    `95% limits of agreement: ${p(a.loaLow)} to ${p(a.loaHigh)} logMAR`,
    `Within +/-0.1 logMAR:    ${p(a.within01, 1)} %`,
    `Within +/-0.2 logMAR:    ${p(a.within02, 1)} %`,
  ];
  if (a.repeat) lines.push(`Test-retest (n=${a.repeat.n}): mean diff ${p(a.repeat.meanDiff)}, coefficient of repeatability ${p(a.repeat.cor)} logMAR`);
  else lines.push('Test-retest:             no repeat_logmar column, skipped');
  return lines.join('\n');
}

function main(argv) {
  const file = argv.find((x, i) => !x.startsWith('--') && argv[i - 1] !== '--out');
  if (!file) {
    console.error('Usage: npm run agreement -- file.csv [--out plot.svg]');
    process.exit(2);
  }
  const rows = parseCsv(readFileSync(file, 'utf8'));
  if (rows.length < 2) throw new Error('need at least 2 rows');
  const a = agreement(rows);
  const outArg = argv.indexOf('--out');
  const svgPath = outArg >= 0 ? argv[outArg + 1] : path.join(path.dirname(file), `${path.basename(file, path.extname(file))}-bland-altman.svg`);
  writeFileSync(svgPath, blandAltmanSvg(rows, a));
  console.log(report(a));
  console.log(`Plot: ${svgPath}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

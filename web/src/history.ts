/**
 * Result history per person: the last 20 checks of each person, kept on this phone only (never in the share link).
 * Older saves held one result per person; historyOf() turns that single result into the first history entry, so nothing is lost.
 */
import { lineIndex } from './optics';
import { getPeople, getSettings, savePerson, type CheckEntry, type EyeResult, type Person } from './store';
import { needsDoctor, personLight } from './verdict';

export const HISTORY_CAP = 20;

const hasResult = (p: Person) => !!(p.right || p.left || p.near);

const slim = (e?: EyeResult) =>
  e ? { line: e.line, logmar: e.logmar, ...(e.pinhole ? { pinhole: { line: e.pinhole.line, logmar: e.pinhole.logmar } } : {}) } : undefined;

/** The check as it stands now, in the small history shape. */
export function snapshot(p: Person, passLine: string): CheckEntry {
  return {
    at: p.at,
    distanceMm: p.distanceMm,
    ...(p.right ? { right: slim(p.right) } : {}),
    ...(p.left ? { left: slim(p.left) } : {}),
    ...(p.near ? { near: p.near.n } : {}),
    // 'borderline' = amber that is not a referral (check this eye again): isReferred() is false for it.
    verdict: personLight(p, passLine) === 'amber' && !needsDoctor(p, passLine) ? 'borderline' : personLight(p, passLine),
  };
}

/** A person's history, oldest first. Old single-result saves migrate here: their one result becomes the one entry. */
export function historyOf(p: Person, passLine = getSettings().passLine): CheckEntry[] {
  if (p.history) return p.history;
  return hasResult(p) ? [snapshot(p, passLine)] : [];
}

/** Same person = same first name, ignoring case and spaces. The family types the name; there is no other identity. */
export function findByName(name: string): Person | undefined {
  const k = name.trim().toLowerCase();
  return k ? getPeople().find((x) => x.name.trim().toLowerCase() === k) : undefined;
}

/**
 * Save a check in progress. One entry per run (matched on `at`), replaced as the run adds eyes and answers.
 * Glasses on file carry over; the "did you go" answer belongs to the older check, so a new check starts without one.
 */
export function recordCheck(p: Person): void {
  const passLine = getSettings().passLine;
  const prev = getPeople().find((x) => x.id === p.id);
  const before = prev ? historyOf(prev, passLine).filter((e) => e.at !== p.at) : [];
  const history = [...before, snapshot(p, passLine)].slice(-HISTORY_CAP);
  const followUp = prev && prev.at === p.at ? prev.followUp : undefined;
  savePerson({ ...p, rx: p.rx ?? prev?.rx, history, ...(followUp ? { followUp } : {}) });
}

// ---------- Trend ----------

export interface EyeTrend {
  eye: 'right' | 'left';
  from: string | null;
  to: string | null;
  /** Lines better (positive) or worse (negative) than the previous check. */
  lines: number;
}

export interface Trend {
  eyes: EyeTrend[];
  /** ISO date of the previous check. */
  since: string;
  /** Set when the two checks were at different distances. */
  distance?: { from: number; to: number };
  /** Some eye lost 2 or more lines. */
  worse2: boolean;
}

/** Position on the line scale, 6/60 = 0 ... 6/6 = 6; worse than 6/60 = -1. */
const pos = (line: string | null) => (line === null ? -1 : lineIndex(line));

/** Compare the newest entry with the one before it. Null with fewer than two entries or no eye tested both times. */
export function trendOf(history: CheckEntry[]): Trend | null {
  if (history.length < 2) return null;
  const cur = history[history.length - 1];
  const prev = history[history.length - 2];
  const eyes: EyeTrend[] = [];
  for (const eye of ['right', 'left'] as const) {
    const a = prev[eye];
    const b = cur[eye];
    if (!a || !b) continue;
    eyes.push({ eye, from: a.line, to: b.line, lines: pos(b.line) - pos(a.line) });
  }
  if (!eyes.length) return null;
  return {
    eyes,
    since: prev.at,
    ...(prev.distanceMm !== cur.distanceMm ? { distance: { from: prev.distanceMm, to: cur.distanceMm } } : {}),
    worse2: eyes.some((e) => e.lines <= -2),
  };
}

type Tr = (key: string, vars?: Record<string, string | number>) => string;

/** "Left eye: 6/9 → 6/12 since 12 Jun (one line worse)". One sentence per eye. */
export function trendLines(t: Trend, tr: Tr, fmtDate: (iso: string) => string): string[] {
  const unseen = tr('res.notseen');
  return t.eyes.map((e) => {
    const eye = tr(e.eye === 'right' ? 'eye.right' : 'eye.left');
    const from = e.from ?? unseen;
    const to = e.to ?? unseen;
    const date = fmtDate(t.since);
    if (e.lines === 0) return tr('hist.same', { eye, to, date });
    const n = Math.abs(e.lines);
    const size = tr(n === 1 ? 'hist.oneLine' : 'hist.nLines', { n });
    return tr(e.lines > 0 ? 'hist.better' : 'hist.worse', { eye, from, to, date, size });
  });
}

// ---------- Sparkline ----------

const SPARK = { w: 150, h: 54, left: 30, right: 6, top: 6, bottom: 6 };
/** Scale from 6/6 (top, logMAR 0) to 6/60 (bottom, logMAR 1). Worse than 6/60 sits on the bottom edge. */
const AXIS = [
  { label: '6/6', logmar: 0 },
  { label: '6/18', logmar: Math.log10(3) },
  { label: '6/60', logmar: 1 },
];

/** logMAR values (oldest first) to the sparkline points' y positions. Exposed for tests. */
export function sparkY(logmar: number): number {
  const c = Math.max(0, Math.min(1, logmar));
  return SPARK.top + c * (SPARK.h - SPARK.top - SPARK.bottom);
}

/** Tiny inline SVG of one eye over time: logMAR, better (6/6) at the top. Null with fewer than two points. */
export function sparklineSvg(history: CheckEntry[], eye: 'right' | 'left', aria: string): string | null {
  const vals = history.map((e) => e[eye]?.logmar).filter((v): v is number => typeof v === 'number');
  if (vals.length < 2) return null;
  const { w, h, left, right } = SPARK;
  const x = (i: number) => left + (i * (w - left - right)) / (vals.length - 1);
  const pts = vals.map((v, i) => `${x(i).toFixed(1)},${sparkY(v).toFixed(1)}`);
  const grid = AXIS.map((a) => `<line x1="${left}" x2="${w - right}" y1="${sparkY(a.logmar).toFixed(1)}" y2="${sparkY(a.logmar).toFixed(1)}" stroke="currentColor" stroke-opacity=".18"/><text x="${left - 3}" y="${(sparkY(a.logmar) + 3).toFixed(1)}" text-anchor="end" font-size="8" fill="currentColor" fill-opacity=".75" font-family="Arial, sans-serif">${a.label}</text>`).join('');
  const dots = pts.map((p, i) => `<circle cx="${p.split(',')[0]}" cy="${p.split(',')[1]}" r="${i === pts.length - 1 ? 3.2 : 2}" fill="currentColor"/>`).join('');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" role="img" aria-label="${aria}" data-eye="${eye}" data-points="${vals.length}">${grid}<polyline points="${pts.join(' ')}" fill="none" stroke="currentColor" stroke-width="1.6"/>${dots}</svg>`;
}

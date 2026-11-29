/**
 * Screener mode (teacher, ASHA, camp volunteer): many people, one fixed pass line, pass or refer per eye.
 * The child points the way the E's arms point; the screener taps or says that direction. Data stays on the phone.
 */
import { read, readList, write } from './store';
import { toCsv } from './report';
import { snellenFeet, snellenLogmar } from './optics';

/**
 * Pass lines a screener can pick.
 * - 6/9: school screening (WHO school eye health guidance refers children who cannot read 6/9).
 * - 6/12: adults (WHO 2023 Package of Eye Care Interventions referral line).
 * - 6/18: community camps (India NPCBVI: presenting vision worse than 6/18 = visual impairment).
 */
export const SCREEN_LINES = ['6/9', '6/12', '6/18'] as const;
export type ScreenLine = (typeof SCREEN_LINES)[number];

/** E's per eye and the number right to pass. 4 of 5: the simulated-patient run showed far fewer false passes than 3 of 5. */
export const SCREEN_PER_LINE = 5;
export const SCREEN_PASS_NEEDED = 4;

export interface Screened {
  name: string;
  age: number | null;
  /** true = passed the line in that eye, false = refer, null = not tested. */
  right: boolean | null;
  left: boolean | null;
  /**
   * Eyes that passed only on a shaky line (borderline.ts): stored as false (not passed) so an older reader still refers
   * them, and listed here so this version shows "retest" instead of "refer".
   */
  retest?: { right?: boolean; left?: boolean };
  /** Did the referred person see an eye doctor? Set later by the screener (see followup.ts). */
  followUp?: 'went' | 'not-yet' | 'booked';
}

export interface Session {
  id: string;
  group: string;
  passLine: ScreenLine;
  distanceMm: number;
  at: string;
  people: Screened[];
  /** Preview chart used (letters or pictures). Absent = the tumbling E. */
  chart?: 'letters' | 'pictures';
}

export const isRetest = (p: Screened, eye: 'right' | 'left') => p[eye] === false && !!p.retest?.[eye];
/** A real refer: an eye that failed the line for sure. A retest eye does not count. */
export const refer = (p: Screened) => (['right', 'left'] as const).some((e) => p[e] === false && !isRetest(p, e));
/** No sure refer, but an eye was borderline: check that eye again. */
export const retest = (p: Screened) => !refer(p) && (isRetest(p, 'right') || isRetest(p, 'left'));

export function summary(s: Session) {
  const tested = s.people.filter((p) => p.right !== null || p.left !== null);
  const referred = tested.filter(refer).length;
  const again = tested.filter(retest).length;
  return { tested: tested.length, referred, retest: again, passed: tested.length - referred - again };
}

/** The local calendar day (YYYY-MM-DD) of a stored ISO time: the day the screener saw on screen, not the UTC day. */
export function localDay(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function sessionCsv(s: Session, labels: { pass: string; refer: string; notTested: string; retest?: string }): string {
  const again = labels.retest ?? 'retest';
  const cell = (p: Screened, eye: 'right' | 'left') => (p[eye] === null ? labels.notTested : isRetest(p, eye) ? again : p[eye] ? labels.pass : labels.refer);
  return toCsv([
    ['group', 'date', 'pass_line', 'distance_m', 'name', 'age', 'right_eye', 'left_eye', 'outcome', 'pass_line_20ft', 'pass_line_logmar', 'retest', ...(s.chart ? ['chart'] : [])],
    ...s.people.map((p) => [s.group, localDay(s.at), s.passLine, s.distanceMm / 1000, p.name, p.age, cell(p, 'right'), cell(p, 'left'), refer(p) ? labels.refer : retest(p) ? again : labels.pass, snellenFeet(s.passLine), snellenLogmar(s.passLine), retest(p) ? again : '', ...(s.chart ? [`${s.chart} (preview, confirm with an eye check)`] : [])]),
  ]);
}

export function getSessions(): Session[] {
  return readList<Session>('screens').filter((s) => Array.isArray(s.people));
}
export function saveSession(s: Session) {
  write('screens', [...getSessions().filter((x) => x.id !== s.id), s]);
}

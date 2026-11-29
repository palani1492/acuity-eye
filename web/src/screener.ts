/**
 * Screener mode (teacher, ASHA, camp volunteer): many people, one fixed pass line, pass or refer per eye.
 * The child points the way the E's arms point; the screener taps or says that direction. Data stays on the phone.
 */
import { read, write } from './store';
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

export const refer = (p: Screened) => p.right === false || p.left === false;

export function summary(s: Session) {
  const tested = s.people.filter((p) => p.right !== null || p.left !== null);
  const referred = tested.filter(refer);
  return { tested: tested.length, referred: referred.length, passed: tested.length - referred.length };
}

export function sessionCsv(s: Session, labels: { pass: string; refer: string; notTested: string }): string {
  const cell = (v: boolean | null) => (v === null ? labels.notTested : v ? labels.pass : labels.refer);
  return toCsv([
    ['group', 'date', 'pass_line', 'distance_m', 'name', 'age', 'right_eye', 'left_eye', 'outcome', 'pass_line_20ft', 'pass_line_logmar', ...(s.chart ? ['chart'] : [])],
    ...s.people.map((p) => [s.group, s.at.slice(0, 10), s.passLine, s.distanceMm / 1000, p.name, p.age, cell(p.right), cell(p.left), refer(p) ? labels.refer : labels.pass, snellenFeet(s.passLine), snellenLogmar(s.passLine), ...(s.chart ? [`${s.chart} (preview, confirm with an eye check)`] : [])]),
  ]);
}

export function getSessions(): Session[] {
  return read<Session[]>('screens', []);
}
export function saveSession(s: Session) {
  write('screens', [...getSessions().filter((x) => x.id !== s.id), s]);
}

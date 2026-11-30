/**
 * "Send to eye doctor": a plain-text summary in the notation clinics use (Snellen 6/x, logMAR, N-size), in English
 * like the slip headings. It goes out only when the person taps the button (WhatsApp or the share sheet); nothing is
 * sent by the app itself. Hints (red-green, Amsler, line clock, colour plates) are listed as hints, never as findings.
 */
import { snellenLogmar } from './optics';
import { FLAGS, type EyeResult, type Person } from './store';
import { pinholeHelps } from './verdict';

const FLAG_EN: Record<(typeof FLAGS)[number], string> = {
  sudden: 'sudden loss of vision',
  curtain: 'curtain or shadow over vision',
  pain: 'eye pain or red eye',
  injury: 'eye injury',
  diabetes: 'diabetes',
};

const CHART_EN: Record<string, string> = { letters: 'Sloan letters', pictures: 'pictures (preview, not validated)' };

function acuity(e: { line: string | null; logmar: number; limited?: true }): string {
  if (e.line === null) return 'worse than 6/60';
  return `${e.limited ? '≥ ' : ''}${e.line} (logMAR ${snellenLogmar(e.line)})`;
}

function eyeLine(label: string, e?: EyeResult): string {
  if (!e) return `${label}: not tested`;
  let s = `${label}: ${acuity(e)}`;
  if (e.borderline) s += ', borderline';
  if (e.pinhole) s += ` | pinhole ${acuity(e.pinhole)}${pinholeHelps(e) ? ', improved' : ', no improvement'}`;
  return s;
}

export interface ClinicianOpts {
  dateText: string;
  passLine: string;
  /** English headline for the result, e.g. "See an eye doctor within a month". */
  outcome: string;
  link: string;
}

export function clinicianSummary(p: Person, o: ClinicianOpts): string {
  const both = (r?: { right?: boolean; left?: boolean }) =>
    [r?.right && 'RE', r?.left && 'LE'].filter(Boolean).join(', ');
  const hints: string[] = [];
  const duo = (['right', 'left'] as const)
    .filter((e) => p.duo?.[e])
    .map((e) => `${e === 'right' ? 'RE' : 'LE'} ${p.duo![e] === 'same' ? 'equal' : `${p.duo![e]} sharper`}`);
  if (duo.length) hints.push(`Duochrome: ${duo.join(', ')}`);
  if (both(p.amsler)) hints.push(`Amsler: distortion reported ${both(p.amsler)}`);
  if (both(p.dial)) hints.push(`Astigmatic dial: lines darker ${both(p.dial)}`);
  if (p.colour === 'possible-rg') hints.push('Colour plates: possible red-green deficiency');
  if (p.colour === 'unreliable') hints.push('Colour plates: unreliable');
  const flags = FLAGS.filter((k) => p.flags?.[k]).map((k) => FLAG_EN[k]);
  const near = p.near ? `Near (binocular, 40 cm): ${p.near.n ? `N${p.near.n}` : 'worse than N24'}` : 'Near: not tested';
  return [
    `Eye screening summary (home screen, not a prescription)`,
    `${p.name}${p.age === null ? '' : `, ${p.age} y`} · ${o.dateText}`,
    `Method: ${CHART_EN[p.chart ?? ''] ?? 'tumbling E'} at ${p.distanceMm / 1000} m, monocular, single optotype in a crowding frame, screen size calibrated with a bank card (ID-1). Referral line ${o.passLine} each eye.`,
    eyeLine('RE', p.right),
    eyeLine('LE', p.left),
    near,
    ...(hints.length ? [`Hints (self-reported, not diagnostic): ${hints.join('; ')}`] : []),
    `Reported warning signs: ${flags.length ? flags.join(', ') : 'none'}`,
    `Screening outcome: ${o.outcome}`,
    `Full result: ${o.link}`,
  ].join('\n');
}

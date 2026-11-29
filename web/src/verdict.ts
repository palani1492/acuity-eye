import { lineByName } from './optics';
import { URGENT_FLAGS, type EyeResult, type Person } from './store';

export type Light = 'green' | 'amber' | 'red';

const EPS = 1e-6;

export function eyePasses(e: EyeResult | undefined, passLine: string): boolean {
  return !!e && e.line !== null && e.logmar <= lineByName(passLine).logmar + EPS;
}

/** Pinhole helped: at least one line better than without it. */
export function pinholeHelps(e: EyeResult): boolean {
  return !!e.pinhole && e.pinhole.line !== null && e.pinhole.logmar < e.logmar - 0.05;
}

/**
 * Traffic light for one person's distance vision.
 * green: both eyes reach the pass line. amber: an eye falls short but the pinhole helps, or the pinhole was not
 * tried (refractive error is the usual cause; WHO). red: an eye falls short and the pinhole does not help, which
 * points away from glasses (cataract, retina, optic nerve) and needs an eye doctor. An eye that cannot see the
 * 6/60 E is red unless the pinhole brought it up: that is the WHO blindness range. Never green with an eye untested.
 */
export function verdict(p: Pick<Person, 'right' | 'left'>, passLine: string): Light {
  const v = chartVerdict(p, passLine);
  return v === 'green' && borderlineEyes(p).length ? 'amber' : v;
}

/** Eyes whose result was too close to call (borderline.ts). Never softens a red or amber; it only keeps a pass from showing green. */
export function borderlineEyes(p: Pick<Person, 'right' | 'left'>): ('right' | 'left')[] {
  return (['right', 'left'] as const).filter((k) => p[k]?.borderline);
}

/** True when the chart alone says green but an eye is borderline: the "check this eye again" state. */
export function onlyBorderline(p: Pick<Person, 'right' | 'left'>, passLine: string): boolean {
  return chartVerdict(p, passLine) === 'green' && borderlineEyes(p).length > 0;
}

function chartVerdict(p: Pick<Person, 'right' | 'left'>, passLine: string): Light {
  const eyes = [p.right, p.left];
  const failing = eyes.filter((e): e is EyeResult => !!e && !eyePasses(e, passLine));
  if (failing.some((e) => (e.pinhole ? !pinholeHelps(e) : e.line === null))) return 'red';
  if (failing.length || eyes.some((e) => !e)) return 'amber';
  return 'green';
}

/**
 * Does this result send the person to an eye doctor? Red and real amber do. Two ambers do not: "borderline, check this
 * eye again" (a re-check comes first) and the preview-chart cap, where green is shown as amber "for information"
 * (optotypes.ts capLight). Both say amber but must not get referral framing: the "Did you go?" card, the referral
 * slip, the class went/booked counts or a "see a doctor" trend flag. A grid or dial worry still counts.
 */
export function needsDoctor(p: Person, passLine: string): boolean {
  const light = personLight(p, passLine);
  if (light !== 'amber') return light === 'red';
  const gridWorry = !!(p.amsler?.right || p.amsler?.left);
  return !(onlyBorderline(p, passLine) && !gridWorry);
}

/** Any red-flag symptom: go to an eye hospital today, whatever the chart says. */
export function urgent(p: Pick<Person, 'flags'>): boolean {
  return URGENT_FLAGS.some((k) => p.flags?.[k]);
}

/** Whole-person light: red-flag symptoms and the Amsler grid can only make it worse than the chart alone. */
export function personLight(p: Person, passLine: string): Light {
  if (urgent(p)) return 'red';
  const v = verdict(p, passLine);
  if (v === 'green' && (p.amsler?.right || p.amsler?.left)) return 'amber';
  return v;
}

/** WHO near-vision impairment is worse than N6 at 40 cm. */
export const NEAR_PASS_N = 6;
export function nearPasses(n: number | null): boolean {
  return n !== null && n <= NEAR_PASS_N;
}

/**
 * Typical reading-glasses power by age when small print is hard (age-related near add, a common optometry rule
 * of thumb: about +1.00 at 40–44 rising to +2.50 by 60). A starting point to try, never a prescription.
 * Under 40, poor near vision is not presbyopia: null means "see an optometrist" instead.
 */
export function readerPower(age: number | null): string | null {
  if (age === null || age < 40) return null;
  if (age < 45) return '+1.00';
  if (age < 50) return '+1.50';
  if (age < 55) return '+2.00';
  if (age < 60) return '+2.25';
  return '+2.50';
}

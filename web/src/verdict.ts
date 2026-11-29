import { lineByName } from './optics';
import type { EyeResult, Person } from './store';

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
  const eyes = [p.right, p.left];
  const failing = eyes.filter((e): e is EyeResult => !!e && !eyePasses(e, passLine));
  if (failing.some((e) => (e.pinhole ? !pinholeHelps(e) : e.line === null))) return 'red';
  if (failing.length || eyes.some((e) => !e)) return 'amber';
  return 'green';
}

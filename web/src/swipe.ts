/**
 * Screener swipe (as in the open-source Peek app): the screener swipes on the E in the direction the child points.
 * A swipe counts when it travels at least MIN_SWIPE_PX; the longer axis wins; a perfect diagonal is ambiguous (null).
 */
import type { Dir } from './staircase';

export const MIN_SWIPE_PX = 40;

export function swipeDir(dx: number, dy: number, min = MIN_SWIPE_PX): Dir | null {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (Math.max(ax, ay) < min || ax === ay) return null;
  if (ax > ay) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

/**
 * Haptic ticks via navigator.vibrate. iOS Safari has no vibrate(): every call is then a quiet no-op.
 * The app has no haptics setting yet, so there is nothing to respect; add the check in buzz() if one appears.
 */
export type HapticEvent = 'accept' | 'again' | 'distance';

/** Milliseconds on/off. Short tick for an accepted answer, double pulse for "didn't catch that", long buzz for a distance alert. */
export function hapticPattern(e: HapticEvent): number | number[] {
  switch (e) {
    case 'accept':
      return 25;
    case 'again':
      return [30, 70, 30];
    case 'distance':
      return 180;
  }
}

type Vibrator = { vibrate?: (p: number | number[]) => boolean };

/** Vibrate for `e`. Returns false when the device cannot (or declines). */
export function buzz(e: HapticEvent, nav: Vibrator | undefined = typeof navigator === 'undefined' ? undefined : navigator): boolean {
  if (!nav || typeof nav.vibrate !== 'function') return false;
  try {
    return nav.vibrate(hapticPattern(e));
  } catch {
    return false;
  }
}

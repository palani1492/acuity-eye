/**
 * Optotype geometry. A tumbling E is 5 strokes tall; each stroke subtends the minimum angle of resolution (MAR).
 * MAR = 10^logMAR arcmin. Letter height = 2·d·tan(5·MAR / 2), with d the viewing distance.
 * Check (WHO 2023 Annex): 6/6 at 3 m is 4.36 mm.
 */

const ARCMIN = Math.PI / (180 * 60);

/** Height in mm of a tumbling E for a logMAR value seen from `distanceMm`. */
export function letterHeightMm(logmar: number, distanceMm: number): number {
  const mar = 10 ** logmar;
  return 2 * distanceMm * Math.tan((5 * mar * ARCMIN) / 2);
}

export interface Line {
  /** Snellen name in metres, as used by Indian programmes (ASHA 6/18, WHO 6/12, schools 6/9). */
  name: string;
  /** Denominator in metres. */
  denom: number;
  logmar: number;
}

/** Indian Snellen lines, largest first. Every referral cut-off used in India is a line: 6/18, 6/12, 6/9. */
export const LINES: readonly Line[] = [60, 36, 24, 18, 12, 9, 6].map((denom) => ({
  name: `6/${denom}`,
  denom,
  logmar: Math.log10(denom / 6),
}));

export function lineByName(name: string): Line {
  const l = LINES.find((x) => x.name === name);
  if (!l) throw new Error(`unknown line ${name}`);
  return l;
}

export function lineIndex(name: string): number {
  return LINES.findIndex((x) => x.name === name);
}

/** Nearest Indian Snellen line for a logMAR value. */
export function logmarToSnellen(logmar: number): string {
  let best = LINES[0];
  for (const l of LINES) if (Math.abs(l.logmar - logmar) < Math.abs(best.logmar - logmar)) best = l;
  return best.name;
}

/** ISO/IEC 7810 ID-1: bank cards, Aadhaar PVC card, driving licence. 85.60 × 53.98 mm. */
export const CARD_WIDTH_MM = 85.6;
export const CARD_HEIGHT_MM = 53.98;

export function pxPerMmFromCard(cardWidthPx: number): number {
  return cardWidthPx / CARD_WIDTH_MM;
}

export function mmToPx(mm: number, pxPerMm: number): number {
  return mm * pxPerMm;
}

/** Near-vision distance, as WHO: 40 cm. */
export const NEAR_MM = 400;

/**
 * Approximate N-notation equivalent at 40 cm. N = point size (1 pt = 0.3528 mm); a lower-case letter's
 * x-height is about half the point size and spans 5 MAR. Approximate: real N charts use Times Roman text.
 */
export function nearEquivalent(n: number, distanceMm = NEAR_MM): { n: number; logmar: number } {
  const xHeightMm = 0.5 * n * 0.3528;
  const arcmin = (2 * Math.atan(xHeightMm / 2 / distanceMm)) / ARCMIN;
  return { n, logmar: Math.log10(arcmin / 5) };
}

/** N sizes shown in the near test, largest first. WHO pass: N6 (some programmes N8). */
export const NEAR_SIZES = [24, 18, 12, 10, 8, 6, 5] as const;

/** 6/x metre Snellen to the 20/x feet equivalent (same ratio): 6/18 → 20/60. */
export function snellenFeet(name: string): string {
  const denom = Number(name.split('/')[1]);
  return `20/${Math.round((denom * 20) / 6)}`;
}

/** logMAR of a 6/x Snellen name, two decimals: 6/6 → 0.00, 6/18 → 0.48. */
export function snellenLogmar(name: string): string {
  const [num, denom] = name.split('/').map(Number);
  return Math.log10(denom / num).toFixed(2);
}

/** The two other scales shown next to a 6/x result, e.g. "20/60 · logMAR 0.48". */
export function acuityAlt(name: string): string {
  return `${snellenFeet(name)} · logMAR ${snellenLogmar(name)}`;
}

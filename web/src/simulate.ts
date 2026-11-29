/**
 * "See what they see" scenes. An ILLUSTRATION, not a medical simulation: real blur depends on the kind of
 * eye problem (glasses, cataract, retina), light and distance. We only turn the measured acuity into a
 * Gaussian blur so a family can picture why the bus board is hard to read.
 */

/** Largest blur, in scene units for sceneScale 1 (the scene is 320 wide). Beyond this the picture is just a smear. */
const MAX_BLUR = 7;
/** Blur per logMAR unit in scene units. 6/18 (logMAR 0.48) gives about 2.4: the route number is soft, the small sign is gone. */
const BLUR_PER_LOGMAR = 5;

/** Gaussian blur radius (stdDeviation) for an eye with this logMAR. 0 at 6/6 or better, grows with logMAR, capped. */
export function blurPx(logmar: number, sceneScale = 1): number {
  if (!Number.isFinite(logmar) || logmar <= 0) return 0;
  return Math.min(MAX_BLUR, logmar * BLUR_PER_LOGMAR) * sceneScale;
}

/** Standard deuteranopia matrix (severity 1.0), Machado, Oliveira & Fernandes 2009, "A Physiologically-based Model for Simulation of Color Vision Deficiency". Applied in linear RGB (the SVG filter default). */
export const DEUTAN_MATRIX = '0.367322 0.860646 -0.227968 0 0  0.280085 0.672501 0.047413 0 0  -0.011820 0.042940 0.968881 0 0  0 0 0 1 0';

let seq = 0;

/** Bus front + shop sign. blur 0 = sharp. Fixed Latin text: it stands for "any small print"; the caller supplies the translated aria text. */
export function sceneSvg(blur: number): string {
  const id = `sim-blur-${++seq}`;
  const f = blur > 0 ? ` filter="url(#${id})"` : '';
  return `<svg viewBox="0 0 320 190" aria-hidden="true" focusable="false" class="sim-svg" data-blur="${blur.toFixed(2)}">
  <defs>${blur > 0 ? `<filter id="${id}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${blur.toFixed(2)}"/></filter>` : ''}</defs>
  <g${f}>
    <rect width="320" height="190" fill="#e9eee9"/>
    <rect y="150" width="320" height="40" fill="#cfc9bb"/>
    <rect x="30" y="8" width="150" height="150" rx="14" fill="#c8402f"/>
    <rect x="38" y="14" width="134" height="40" rx="6" fill="#17201d"/>
    <text x="48" y="43" font-size="30" font-weight="700" fill="#ffd34d" font-family="Arial, sans-serif">47A</text>
    <text x="106" y="43" font-size="13" font-weight="700" fill="#ffd34d" font-family="Arial, sans-serif">CHENNAI</text>
    <rect x="42" y="62" width="126" height="48" rx="6" fill="#bfd6df"/>
    <line x1="105" y1="62" x2="105" y2="110" stroke="#17201d" stroke-width="3"/>
    <circle cx="56" cy="130" r="9" fill="#fff6c9" stroke="#17201d" stroke-width="2"/>
    <circle cx="154" cy="130" r="9" fill="#fff6c9" stroke="#17201d" stroke-width="2"/>
    <rect x="40" y="148" width="130" height="10" rx="3" fill="#17201d"/>
    <rect x="196" y="40" width="112" height="46" rx="4" fill="#fffdf8" stroke="#1d3b33" stroke-width="3"/>
    <text x="252" y="58" text-anchor="middle" font-size="9" font-weight="700" fill="#1d3b33" font-family="Arial, sans-serif">SRI MURUGAN</text>
    <text x="252" y="73" text-anchor="middle" font-size="9" fill="#1d3b33" font-family="Arial, sans-serif">MEDICAL STORE</text>
    <rect x="248" y="86" width="8" height="64" fill="#5b625e"/>
  </g>
</svg>`;
}

/** Traffic light and two fruit, each with a text label so colour is never the only clue. deutan = red-green simulation. */
export function coloursSvg(deutan: boolean, labels: { red: string; green: string }): string {
  const id = `sim-deutan-${++seq}`;
  const f = deutan ? ` filter="url(#${id})"` : '';
  return `<svg viewBox="0 0 220 110" aria-hidden="true" focusable="false" class="sim-svg sim-colours" data-deutan="${deutan}">
  <defs>${deutan ? `<filter id="${id}"><feColorMatrix type="matrix" values="${DEUTAN_MATRIX}"/></filter>` : ''}</defs>
  <rect width="220" height="110" fill="#fffdf8"/>
  <g${f}>
    <rect x="14" y="8" width="34" height="94" rx="8" fill="#17201d"/>
    <circle cx="31" cy="30" r="12" fill="#d92d20"/>
    <circle cx="31" cy="80" r="12" fill="#2fb344"/>
    <circle cx="105" cy="46" r="26" fill="#d92d20"/>
    <path d="M105 20 q8 -14 18 -12 q-2 12 -18 12z" fill="#2fb344"/>
    <circle cx="170" cy="46" r="26" fill="#2fb344"/>
    <path d="M170 20 q8 -14 18 -12 q-2 12 -18 12z" fill="#6b4a2b"/>
  </g>
  <g font-family="Arial, sans-serif" font-size="10" font-weight="700" fill="#17201d" text-anchor="middle">
    <text x="105" y="95">${labels.red}</text>
    <text x="170" y="95">${labels.green}</text>
  </g>
</svg>`;
}

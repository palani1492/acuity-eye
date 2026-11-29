import { eyePasses, pinholeHelps } from './verdict';
import type { EyeResult, Person } from './store';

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

/** The bus and shop-sign picture itself (no filter), shared by every view. */
const SCENE_BODY = `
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
`;

/** How a cataract-style view is drawn: blur plus a veil of haze, lost contrast and a slight yellowing. All 0..1 except contrast (1 = unchanged). */
export interface CataractParams {
  blur: number;
  haze: number;
  contrast: number;
  yellow: number;
}

/**
 * Cataract-style illustration for an eye with this logMAR: softer than plain blur, with a milky veil, washed-out
 * contrast and a warm yellow cast (a clouded lens scatters light and filters out blue). Not a medical simulation.
 */
export function cataractParams(logmar: number, sceneScale = 1): CataractParams {
  const l = Number.isFinite(logmar) ? Math.max(0, logmar) : 0;
  const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
  return {
    blur: blurPx(l, sceneScale) * 0.8,
    haze: clamp(0.1 + l * 0.3, 0.1, 0.4),
    contrast: clamp(1 - l * 0.4, 0.55, 1),
    yellow: clamp(0.1 + l * 0.2, 0.1, 0.32),
  };
}

/**
 * Show the cataract-style view when glasses probably will not fix it (the pinhole did not help, or an eye cannot read
 * the biggest letters) or when the person is 50 or older with reduced vision (cataract is the commonest cause at that age).
 */
export function showCataractView(p: Pick<Person, 'right' | 'left' | 'age'>, passLine: string): boolean {
  const tested = [p.right, p.left].filter((e): e is EyeResult => !!e);
  const failing = tested.filter((e) => !eyePasses(e, passLine));
  if (!failing.length) return false;
  if (failing.some((e) => (e.pinhole ? !pinholeHelps(e) : e.line === null))) return true;
  return p.age !== null && p.age >= 50;
}

/** Bus front + shop sign. blur 0 = sharp; `cat` adds the cataract-style haze, contrast loss and yellowing. Fixed Latin text: it stands for "any small print"; the caller supplies the translated aria text. */
export function sceneSvg(blur: number, cat?: Omit<CataractParams, 'blur'>): string {
  const id = `sim-blur-${++seq}`;
  const f = blur > 0 || cat ? ` filter="url(#${id})"` : '';
  let filter = '';
  if (blur > 0 || cat) {
    const c = cat?.contrast ?? 1;
    const off = (1 - c) / 2;
    const b = 1 - (cat?.yellow ?? 0);
    const matrix = `${c} 0 0 0 ${off.toFixed(3)}  0 ${c} 0 0 ${off.toFixed(3)}  0 0 ${(c * b).toFixed(3)} 0 ${(off * b).toFixed(3)}  0 0 0 1 0`;
    filter = `<filter id="${id}" x="-10%" y="-10%" width="120%" height="120%">${blur > 0 ? `<feGaussianBlur stdDeviation="${blur.toFixed(2)}"/>` : ''}${cat ? `<feColorMatrix type="matrix" values="${matrix}"/>` : ''}</filter>`;
  }
  const veil = cat ? `<rect width="320" height="190" fill="#fff8e1" fill-opacity="${cat.haze.toFixed(2)}"/>` : '';
  return `<svg viewBox="0 0 320 190" aria-hidden="true" focusable="false" class="sim-svg" data-blur="${blur.toFixed(2)}"${cat ? ` data-cataract="1" data-haze="${cat.haze.toFixed(2)}" data-contrast="${cat.contrast.toFixed(2)}" data-yellow="${cat.yellow.toFixed(2)}"` : ''}>
  <defs>${filter}</defs>
  <g${f}>${SCENE_BODY}  </g>
  ${veil}
</svg>`;
}

/** General examples of two other eye problems, drawn over the same picture. Not this person. */
export function otherSceneSvg(kind: 'tunnel' | 'blot'): string {
  const id = `sim-other-${++seq}`;
  const grad =
    kind === 'tunnel'
      ? `<radialGradient id="${id}" cx="50%" cy="50%" r="62%"><stop offset="0.28" stop-color="#101412" stop-opacity="0"/><stop offset="0.5" stop-color="#101412" stop-opacity="0.96"/></radialGradient>`
      : `<radialGradient id="${id}" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#2a2f2c" stop-opacity="0.95"/><stop offset="0.6" stop-color="#2a2f2c" stop-opacity="0.9"/><stop offset="1" stop-color="#2a2f2c" stop-opacity="0"/></radialGradient>`;
  const shape = kind === 'tunnel' ? `<rect width="320" height="190" fill="url(#${id})"/>` : `<ellipse cx="160" cy="95" rx="52" ry="46" fill="url(#${id})"/>`;
  return `<svg viewBox="0 0 320 190" aria-hidden="true" focusable="false" class="sim-svg" data-other="${kind}">
  <defs>${grad}</defs>
  <g>${SCENE_BODY}  </g>
  ${shape}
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

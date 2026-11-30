/**
 * Her clinic, painted. The doctor's portrait is a soft, hand-painted illustration with an out-of-focus clinic behind her
 * (window light, a wall chart). These scenes continue that room in the same palette and the same shallow focus, so the
 * props read as background, never as clip-art. Decoration only: aria-hidden, no text a screen reader would read.
 * Never used on the eye-test stage: the letter sits on a plain white lightbox (styles.css, "Her clinic").
 */

const WOOD = '#9b6a45';
const WOOD_HI = '#c08f62';
const WOOD_LO = '#6f4630';
const METAL = '#6d6470';
const LEAF = '#6e8c58';
const LEAF_DK = '#4f6d43';

/** The chart on her wall, out of focus like the one behind her portrait. */
function wallChart(x: number, y: number, w: number) {
  const h = w * 1.45;
  const rows: [string, number][] = [
    ['E', 0.36],
    ['F P', 0.2],
    ['T O Z', 0.14],
    ['L P E D', 0.1],
    ['P E C F D', 0.075],
  ];
  let ty = y + w * 0.12;
  const letters = rows
    .map(([s, k]) => {
      const fs = w * k;
      ty += fs * 1.18;
      return `<text x="${x + w / 2}" y="${ty.toFixed(1)}" font-size="${fs.toFixed(1)}" text-anchor="middle" font-weight="700" letter-spacing="${(fs * 0.18).toFixed(1)}">${s}</text>`;
    })
    .join('');
  return `<g filter="url(#cl-far)">
    <rect x="${x - 3}" y="${y - 3}" width="${w + 6}" height="${h + 6}" rx="3" fill="#7a5a44"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="#fffaf1"/>
    <g fill="#3e342d" font-family="Georgia, serif">${letters}</g>
  </g>`;
}

/** A trial-lens case: an open wooden tray of lens rings on navy velvet, its lid propped open behind it. */
function lensCase(x: number, y: number, w: number) {
  const h = w * 0.3;
  const cols = 9;
  const r = (w - 14) / cols / 2 - 1.1;
  let rings = '';
  for (let row = 0; row < 2; row++)
    for (let c = 0; c < cols; c++) {
      const cx = x + 7 + r + 1.1 + c * (r * 2 + 2.2);
      const cy = y + h * (row ? 0.71 : 0.33);
      const gold = (c + row) % 3 === 0;
      rings += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="#e6edf2" fill-opacity=".6" stroke="${gold ? '#d5a548' : '#c9ced6'}" stroke-width="1.5"/>`;
    }
  const lid = h * 0.75;
  return `<g>
    <path d="M${x + 3} ${y} l4 -${lid} h${w - 14} l4 ${lid} z" fill="${WOOD_HI}"/>
    <path d="M${x + 7} ${y - 1} l3 -${lid - 4} h${w - 20} l3 ${lid - 4} z" fill="#34406a"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.5" fill="${WOOD}"/>
    <rect x="${x + 4}" y="${y + 3}" width="${w - 8}" height="${h - 6}" rx="1.5" fill="#2b3658"/>
    ${rings}
    <rect x="${x}" y="${y}" width="${w}" height="1.6" fill="${WOOD_HI}"/>
  </g>`;
}

/** A framed certificate on the wall: cream paper, a heading line, text lines and a gold seal. */
function certificate(x: number, y: number, w: number) {
  const h = w * 0.78;
  return `<g filter="url(#cl-far)">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="#8a6446"/>
    <rect x="${x + 2.5}" y="${y + 2.5}" width="${w - 5}" height="${h - 5}" fill="#fffaf0"/>
    <rect x="${x + w * 0.22}" y="${y + h * 0.2}" width="${w * 0.56}" height="2.2" fill="#3e342d" opacity=".7"/>
    <rect x="${x + w * 0.16}" y="${y + h * 0.42}" width="${w * 0.68}" height="1.2" fill="#3e342d" opacity=".35"/>
    <rect x="${x + w * 0.16}" y="${y + h * 0.54}" width="${w * 0.5}" height="1.2" fill="#3e342d" opacity=".35"/>
    <circle cx="${x + w * 0.76}" cy="${y + h * 0.72}" r="${w * 0.09}" fill="#d5a548"/>
  </g>`;
}

/** A phoropter: the refraction head with its two lens wheels, on a stand arm. */
function phoropter(x: number, y: number, s: number) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <rect x="22" y="-40" width="4" height="26" fill="${METAL}"/>
    <rect x="4" y="-44" width="40" height="6" rx="3" fill="#7d7480"/>
    <path d="M-30 -14 q54 -14 108 0 v20 q-54 12 -108 0 z" fill="#5a5260"/>
    <circle cx="-8" cy="0" r="17" fill="#4b4452"/>
    <circle cx="56" cy="0" r="17" fill="#4b4452"/>
    <circle cx="-8" cy="0" r="11" fill="#2a2633" stroke="#9a92a0" stroke-width="2"/>
    <circle cx="56" cy="0" r="11" fill="#2a2633" stroke="#9a92a0" stroke-width="2"/>
    <circle cx="-8" cy="0" r="4.5" fill="#cfe0ea" opacity=".75"/>
    <circle cx="56" cy="0" r="4.5" fill="#cfe0ea" opacity=".75"/>
    <circle cx="24" cy="-6" r="5" fill="#d5a548"/>
  </g>`;
}

/** A leafy plant in a cream pot with a navy band. */
function plant(x: number, y: number, s: number) {
  const leaf = (a: number, l: number, c: string) =>
    `<path transform="rotate(${a})" d="M0 0 C ${l * 0.28} -${l * 0.2}, ${l * 0.3} -${l * 0.75}, 0 -${l} C -${l * 0.3} -${l * 0.75}, -${l * 0.28} -${l * 0.2}, 0 0 z" fill="${c}"/>`;
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <g transform="translate(0 -38)"><g class="cl-leaves">
      ${leaf(-62, 62, LEAF_DK)}${leaf(-34, 78, LEAF)}${leaf(-8, 88, LEAF_DK)}${leaf(16, 80, LEAF)}${leaf(42, 66, LEAF_DK)}${leaf(66, 50, LEAF)}${leaf(-84, 44, LEAF)}
    </g></g>
    <path d="M-26 -40 h52 l-6 40 h-40 z" fill="#f4e6d2"/>
    <rect x="-26" y="-40" width="52" height="6" rx="2" fill="#e7d3b6"/>
    <rect x="-23.5" y="-24" width="47" height="5" fill="#2b3658"/>
  </g>`;
}

const DEFS = `<defs>
  <filter id="cl-far" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.6"/></filter>
  <filter id="cl-mid" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="0.8"/></filter>
  <linearGradient id="cl-beam" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#fffaf0" stop-opacity=".85"/>
    <stop offset="1" stop-color="#fffaf0" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="cl-window" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fffdf7"/>
    <stop offset="1" stop-color="#fdf0dc"/>
  </linearGradient>
</defs>`;

/**
 * Home: the corner of her consulting room. A window throws light across the wall, the chart hangs beside it, and a shelf
 * holds the trial-lens case and the phoropter; a plant stands at the end. The portrait and her words sit in front.
 * Drawn on a 400x210 canvas; CSS crops it (slice) for narrow and short screens.
 */
export function clinicScene(): string {
  return `<svg class="clinic-scene" viewBox="0 0 400 210" preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">
  ${DEFS}
  <g filter="url(#cl-far)">
    <rect x="14" y="-8" width="74" height="132" rx="3" fill="#e8cfae"/>
    <rect x="19" y="-3" width="64" height="122" rx="2" fill="url(#cl-window)"/>
    <rect x="49" y="-3" width="4" height="122" fill="#e8cfae"/>
    <rect x="19" y="40" width="64" height="4" fill="#e8cfae"/>
    <rect x="10" y="118" width="82" height="7" rx="2" fill="#dcbc93"/>
  </g>
  <g class="cl-light">
    <path d="M88 0 L250 210 L330 210 L150 0 Z" fill="url(#cl-beam)" opacity=".55"/>
    <path d="M84 40 L190 210 L226 210 L104 40 Z" fill="url(#cl-beam)" opacity=".35"/>
  </g>
  ${wallChart(110, 6, 44)}
  ${certificate(168, 12, 30)}
  <g filter="url(#cl-mid)">
    <rect x="206" y="56" width="198" height="6" rx="1.5" fill="${WOOD}"/>
    <rect x="206" y="56" width="198" height="1.6" fill="${WOOD_HI}"/>
    <path d="M206 62 h198 v5 h-198 z" fill="#000" opacity=".07"/>
    <path d="M222 62 l7 14 h4 l-3 -14 z M392 62 l-7 14 h-4 l3 -14 z" fill="${WOOD_LO}"/>
    ${lensCase(214, 30, 88)}
    ${phoropter(334, 40, 0.5)}
  </g>
  ${plant(388, 56, 0.42)}
</svg>`;
}

/**
 * Small QR Code encoder (ISO/IEC 18004): byte mode, error correction level L, versions 1-40, best of 8 masks.
 * Written here so the app needs no QR dependency. The unit test compares its output module by module with a
 * recorded matrix from the MIT-licensed `qrcode-generator` package (checked offline once; not a dependency).
 */

/** Per version, level L: [blocks, total codewords per block, data codewords per block, (blocks, total, data)]. */
const RS_L: number[][] = [[1,26,19],[1,44,34],[1,70,55],[1,100,80],[1,134,108],[2,86,68],[2,98,78],[2,121,97],[2,146,116],[2,86,68,2,87,69],[4,101,81],[2,116,92,2,117,93],[4,133,107],[3,145,115,1,146,116],[5,109,87,1,110,88],[5,122,98,1,123,99],[1,135,107,5,136,108],[5,150,120,1,151,121],[3,141,113,4,142,114],[3,135,107,5,136,108],[4,144,116,4,145,117],[2,139,111,7,140,112],[4,151,121,5,152,122],[6,147,117,4,148,118],[8,132,106,4,133,107],[10,142,114,2,143,115],[8,152,122,4,153,123],[3,147,117,10,148,118],[7,146,116,7,147,117],[5,145,115,10,146,116],[13,145,115,3,146,116],[17,145,115],[17,145,115,1,146,116],[13,145,115,6,146,116],[12,151,121,7,152,122],[6,151,121,14,152,122],[17,152,122,4,153,123],[4,152,122,18,153,123],[20,147,117,4,148,118],[19,148,118,6,149,119]];

const EXP = new Array<number>(512);
const LOG = new Array<number>(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 256) x ^= 0x11d;
}
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const gmul = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function rsGenerator(n: number): number[] {
  let g = [1];
  for (let i = 0; i < n; i++) {
    const next = new Array<number>(g.length + 1).fill(0);
    g.forEach((c, j) => {
      next[j] ^= c;
      next[j + 1] ^= gmul(c, EXP[i]);
    });
    g = next;
  }
  return g;
}

function rsEc(data: number[], n: number): number[] {
  const g = rsGenerator(n);
  const res = new Array<number>(n).fill(0);
  for (const d of data) {
    const f = d ^ res[0];
    res.shift();
    res.push(0);
    if (f) for (let i = 0; i < n; i++) res[i] ^= gmul(g[i + 1], f);
  }
  return res;
}

function blocksOf(v: number): { total: number; data: number }[] {
  const r = RS_L[v - 1];
  const out: { total: number; data: number }[] = [];
  for (let i = 0; i < r.length; i += 3) for (let k = 0; k < r[i]; k++) out.push({ total: r[i + 1], data: r[i + 2] });
  return out;
}
const dataCapacity = (v: number) => blocksOf(v).reduce((s, b) => s + b.data, 0);

function alignPositions(v: number): number[] {
  if (v === 1) return [];
  const n = Math.floor(v / 7) + 2;
  const size = 4 * v + 17;
  const step = v === 32 ? 26 : Math.ceil((size - 13) / (n - 1) / 2) * 2;
  const pos = [6];
  for (let p = size - 7; pos.length < n; p -= step) pos.splice(1, 0, p);
  return pos;
}

function bch(value: number, poly: number): number {
  const deg = (x: number) => 31 - Math.clz32(x);
  let d = value << deg(poly);
  while (deg(d) >= deg(poly)) d ^= poly << (deg(d) - deg(poly));
  return d;
}

const MASKS: ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

function penalty(m: boolean[][]): number {
  const n = m.length;
  let p = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      let run = 1;
      for (let j = 1; j < n; j++) {
        const a = pass ? m[j][i] : m[i][j];
        const b = pass ? m[j - 1][i] : m[i][j - 1];
        if (a === b) run++;
        else {
          if (run >= 5) p += 3 + run - 5;
          run = 1;
        }
      }
      if (run >= 5) p += 3 + run - 5;
    }
  }
  for (let r = 0; r < n - 1; r++)
    for (let c = 0; c < n - 1; c++) {
      const s = m[r][c];
      if (s === m[r][c + 1] && s === m[r + 1][c] && s === m[r + 1][c + 1]) p += 3;
    }
  const pat = [true, false, true, true, true, false, true];
  for (let i = 0; i < n; i++)
    for (let j = 0; j + 6 < n; j++) {
      for (const get of [(k: number) => m[i][k], (k: number) => m[k][i]]) {
        if (!pat.every((x, k) => get(j + k) === x)) continue;
        const white = (a: number, b: number) => {
          for (let k = a; k < b; k++) if (k >= 0 && k < n && get(k)) return false;
          return true;
        };
        if ((white(j - 4, j) || white(j + 7, j + 11))) p += 40;
      }
    }
  let dark = 0;
  for (const row of m) for (const x of row) if (x) dark++;
  p += Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
  return p;
}

/** Module matrix (true = dark) for the UTF-8 text, or null when it does not fit in version 40. */
export function qrMatrix(text: string, forceMask?: number): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(text)];
  let v = 1;
  while (v <= 40 && 4 + (v > 9 ? 16 : 8) + bytes.length * 8 > dataCapacity(v) * 8) v++;
  if (v > 40) return null;
  const bits: number[] = [];
  const put = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  put(4, 4);
  put(bytes.length, v > 9 ? 16 : 8);
  bytes.forEach((b) => put(b, 8));
  const cap = dataCapacity(v) * 8;
  put(0, Math.min(4, cap - bits.length));
  while (bits.length % 8) bits.push(0);
  const words: number[] = [];
  for (let i = 0; i < bits.length; i += 8) words.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; words.length < dataCapacity(v); pad ^= 0xec ^ 0x11) words.push(pad);

  const blocks = blocksOf(v);
  const dBlocks: number[][] = [];
  const eBlocks: number[][] = [];
  let off = 0;
  for (const b of blocks) {
    const d = words.slice(off, off + b.data);
    off += b.data;
    dBlocks.push(d);
    eBlocks.push(rsEc(d, b.total - b.data));
  }
  const out: number[] = [];
  const maxD = Math.max(...blocks.map((b) => b.data));
  for (let i = 0; i < maxD; i++) for (const d of dBlocks) if (i < d.length) out.push(d[i]);
  for (let i = 0; i < eBlocks[0].length; i++) for (const e of eBlocks) out.push(e[i]);

  const n = 4 * v + 17;
  const fn: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const base: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const set = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && r < n && c >= 0 && c < n) {
      base[r][c] = dark;
      fn[r][c] = true;
    }
  };
  const finder = (r0: number, c0: number) => {
    for (let r = -1; r <= 7; r++)
      for (let c = -1; c <= 7; c++) {
        const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        set(r0 + r, c0 + c, inside && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)));
      }
  };
  finder(0, 0);
  finder(0, n - 7);
  finder(n - 7, 0);
  const ap = alignPositions(v);
  for (const r of ap)
    for (const c of ap) {
      if (fn[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
    }
  for (let i = 8; i < n - 8; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (let i = 0; i < 9; i++) {
    fn[8][i] = true;
    fn[i][8] = true;
  }
  for (let i = 0; i < 8; i++) {
    fn[8][n - 1 - i] = true;
    fn[n - 1 - i][8] = true;
  }
  set(n - 8, 8, true);
  if (v >= 7) {
    const info = (v << 12) | bch(v, 0x1f25);
    for (let i = 0; i < 18; i++) {
      const bit = ((info >> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = (i % 3) + n - 11;
      set(a, b, bit);
      set(b, a, bit);
    }
  }
  const place: { r: number; c: number }[] = [];
  for (let c = n - 1, up = true; c > 0; c -= 2, up = !up) {
    if (c === 6) c--;
    for (let k = 0; k < n; k++) {
      const r = up ? n - 1 - k : k;
      for (const cc of [c, c - 1]) if (!fn[r][cc]) place.push({ r, c: cc });
    }
  }
  const dbits: boolean[] = [];
  for (const w of out) for (let i = 7; i >= 0; i--) dbits.push(((w >> i) & 1) === 1);

  let best: boolean[][] | null = null;
  let bestP = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    if (forceMask !== undefined && mask !== forceMask) continue;
    const m = base.map((row) => row.slice());
    place.forEach((p, i) => {
      m[p.r][p.c] = (dbits[i] ?? false) !== MASKS[mask](p.r, p.c);
    });
    const data = (1 << 3) | mask; // level L = 01, then the mask number
    const fmt = ((data << 10) | bch(data, 0x537)) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
      const bit = ((fmt >> i) & 1) === 1;
      if (i < 6) m[i][8] = bit;
      else if (i < 8) m[i + 1][8] = bit;
      else m[n - 15 + i][8] = bit;
      if (i < 8) m[8][n - 1 - i] = bit;
      else if (i < 9) m[8][15 - i] = bit;
      else m[8][14 - i] = bit;
    }
    m[n - 8][8] = true;
    const p = penalty(m);
    if (p < bestP) {
      bestP = p;
      best = m;
    }
  }
  return best;
}

/** Inline SVG (crisp edges, 4-module quiet zone). Null when the text is too long for a QR code. */
export function qrSvg(text: string, label = 'QR code'): string | null {
  const m = qrMatrix(text);
  if (!m) return null;
  const n = m.length;
  const q = 4;
  let d = '';
  m.forEach((row, r) =>
    row.forEach((x, c) => {
      if (x) d += `M${c + q} ${r + q}h1v1h-1z`;
    }),
  );
  return `<svg class="qr" viewBox="0 0 ${n + 2 * q} ${n + 2 * q}" shape-rendering="crispEdges" role="img" aria-label="${label}" data-modules="${n}"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

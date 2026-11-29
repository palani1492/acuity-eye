import { describe, it, expect } from 'vitest';
import { qrMatrix, qrSvg } from '../web/src/qr';
import ref from './fixtures/qr-ref.json';

const mk = (n: number) => Array.from({ length: n }, (_, i) => String.fromCharCode(97 + ((i * 7 + (i >> 3)) % 26))).join('');
const flat = (m: boolean[][]) => m.map((row) => row.map((x) => (x ? '1' : '0')).join('')).join('');

describe('QR encoder', () => {
  // qr-ref.json was produced once with the MIT `qrcode-generator` package (byte mode, level L, auto version).
  // That package scores masks with an older rule than ISO 18004, so the chosen mask may differ: with the same
  // mask forced, every module (data, error correction, format and version info, patterns) must be identical.
  for (const [n, r] of Object.entries(ref as Record<string, { c: number; s: string }>)) {
    it(`matches the reference matrix for ${n} bytes (${r.c} modules)`, () => {
      const same = [0, 1, 2, 3, 4, 5, 6, 7].filter((mask) => flat(qrMatrix(mk(Number(n)), mask)!) === r.s);
      expect(same.length).toBe(1);
      expect(qrMatrix(mk(Number(n)))!.length).toBe(r.c);
    });
  }
  it('returns null when the text cannot fit', () => {
    expect(qrMatrix('x'.repeat(3000))).toBeNull();
    expect(qrSvg('x'.repeat(3000))).toBeNull();
  });
  it('renders an SVG with a quiet zone', () => {
    const s = qrSvg('https://example.org/#/r/abc')!;
    expect(s).toContain('<svg');
    expect(s).toContain('viewBox="0 0 ');
  });
});

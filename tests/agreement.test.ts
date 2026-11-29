import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
// @ts-expect-error plain .mjs script, no types
import { agreement, blandAltmanSvg, parseCsv } from '../scripts/agreement.mjs';

const csv = `# comment
id,eye,chart_logmar,app_logmar,repeat_logmar
a,right,0.0,0.1,0.1
a,left,0.2,0.2,0.3
b,right,0.3,0.1,
b,left,0.4,0.5,
`;

describe('agreement script', () => {
  const rows = parseCsv(csv);
  it('parses, skipping comments and blank repeat cells', () => {
    expect(rows).toHaveLength(4);
    expect(rows[2].repeat).toBeNull();
    expect(rows[1].repeat).toBe(0.3);
  });
  it('bias, SD and limits of agreement', () => {
    const a = agreement(rows); // diffs: 0.1, 0, -0.2, 0.1
    expect(a.bias).toBeCloseTo(0, 10);
    expect(a.sd).toBeCloseTo(Math.sqrt((0.01 + 0 + 0.04 + 0.01) / 3), 10);
    expect(a.loaHigh - a.bias).toBeCloseTo(1.96 * a.sd, 10);
    expect(a.within01).toBe(75); // |-0.2| is outside 0.1; 0.1 steps count as inside
    expect(a.within02).toBe(100);
  });
  it('coefficient of repeatability from repeat - app', () => {
    const a = agreement(rows); // repeat - app: 0.0, 0.1
    expect(a.repeat.n).toBe(2);
    expect(a.repeat.cor).toBeCloseTo(1.96 * Math.sqrt(0.005), 10);
  });
  it('skips repeatability when there is no repeat data', () => {
    expect(agreement(rows.map((r: { repeat: number | null }) => ({ ...r, repeat: null }))).repeat).toBeNull();
  });
  it('rejects a CSV with a missing column or a bad number', () => {
    expect(() => parseCsv('id,eye,chart_logmar\na,right,0.1')).toThrow(/app_logmar/);
    expect(() => parseCsv('id,eye,chart_logmar,app_logmar\na,right,x,0.1')).toThrow(/numbers/);
  });
  it('draws an SVG with a point per eye', () => {
    const svg = blandAltmanSvg(rows, agreement(rows)) as string;
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg.match(/<circle/g)).toHaveLength(4);
  });
  it('the synthetic example file runs', () => {
    const text = readFileSync('eval/agreement-example.csv', 'utf8');
    expect(text).toMatch(/SYNTHETIC/);
    const a = agreement(parseCsv(text));
    expect(a.n).toBe(24);
    expect(a.repeat.n).toBe(11);
  });
});

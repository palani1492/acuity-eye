import { describe, it, expect } from 'vitest';
import { crowdingFrame, framedEsvg } from '../web/src/crowding';

describe('crowding frame geometry', () => {
  it('ideal: line = stroke (h/5), gap = h/2, outer side = 2.4 h', () => {
    const f = crowdingFrame(100, 1000);
    expect(f.framed).toBe(true);
    expect(f.line).toBe(20);
    expect(f.gap).toBe(50);
    expect(f.side).toBeCloseTo(240, 9);
    expect(f.height).toBe(100);
  });

  it('shrinks the frame line first, keeping the full gap', () => {
    // 100 px E, room for 230: line 20 -> 15, gap stays 50.
    const f = crowdingFrame(100, 230);
    expect(f.gap).toBe(50);
    expect(f.line).toBeCloseTo(15, 9);
    expect(f.side).toBeCloseTo(230, 9);
  });

  it('then shrinks the gap, never the E; the line stops at 1 px', () => {
    // 100 px E, room for 150: line at its 1 px floor, gap (150 - 100 - 2) / 2 = 24 (>= one stroke, 20).
    const f = crowdingFrame(100, 150);
    expect(f.framed).toBe(true);
    expect(f.line).toBe(1);
    expect(f.gap).toBe(24);
    expect(f.height).toBe(100);
    expect(f.side).toBeCloseTo(150, 9);
  });

  it('drops the frame when even one stroke of gap and a 1 px line do not fit', () => {
    // minimum side = 100 + 2*20 + 2*1 = 142
    expect(crowdingFrame(100, 142).framed).toBe(true);
    const f = crowdingFrame(100, 141);
    expect(f.framed).toBe(false);
    expect(f.side).toBe(100);
    expect(f.height).toBe(100);
  });

  it('the E alone that is bigger than the room still draws at its full size, unframed', () => {
    const f = crowdingFrame(300, 200);
    expect(f.framed).toBe(false);
    expect(f.height).toBe(300);
  });

  it('a tiny E keeps its thin frame line (the stroke is under 1 px)', () => {
    const f = crowdingFrame(4, 100);
    expect(f.line).toBeCloseTo(0.8, 9);
    expect(f.gap).toBe(2);
  });

  it('the SVG keeps the E exact: 1 grid unit = h/5 px with or without a frame', () => {
    const { svg, frame } = framedEsvg(100, 90, 1000);
    const vb = svg.match(/viewBox="([^"]+)"/)![1].split(' ').map(Number);
    const w = Number(svg.match(/ width="([^"]+)"/)![1]);
    expect(w / vb[2]).toBeCloseTo(100 / 5, 6); // px per grid unit
    expect(w).toBeCloseTo(frame.side, 6);
    expect(svg).toContain('data-testid="crowd-frame"');
    expect(svg).toContain('rotate(90 2.5 2.5)');
    const bare = framedEsvg(100, 0, 100).svg;
    expect(bare).not.toContain('crowd-frame');
    expect(bare).toContain('viewBox="0 0 5 5"');
  });
});

import { describe, expect, it, vi } from 'vitest';
import { buzz, hapticPattern } from '../web/src/haptics';

describe('haptic patterns', () => {
  it('accept is a short 20 to 30 ms tick', () => {
    const p = hapticPattern('accept') as number;
    expect(p).toBeGreaterThanOrEqual(20);
    expect(p).toBeLessThanOrEqual(30);
  });
  it('again is a double pulse', () => {
    const p = hapticPattern('again') as number[];
    expect(p).toHaveLength(3);
    expect(p[0]).toBe(p[2]);
  });
  it('distance alert is longer than a tick', () => {
    expect(hapticPattern('distance') as number).toBeGreaterThan(100);
  });
  it('buzz sends the pattern to a stubbed vibrate', () => {
    const vibrate = vi.fn(() => true);
    expect(buzz('accept', { vibrate })).toBe(true);
    expect(vibrate).toHaveBeenCalledWith(25);
    buzz('again', { vibrate });
    expect(vibrate).toHaveBeenLastCalledWith([30, 70, 30]);
  });
  it('is a quiet no-op without vibrate (iOS Safari) or when it throws', () => {
    expect(buzz('accept', {})).toBe(false);
    expect(buzz('accept', undefined)).toBe(false);
    expect(buzz('accept', { vibrate: () => { throw new Error('blocked'); } })).toBe(false);
  });
});

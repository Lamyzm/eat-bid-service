import { describe, expect, test } from 'bun:test';

import { heatOf, tileHeatOf } from './heat';

describe('건수의 짙기', () => {
  test('0건은 칠하지 않고, 1건은 0건과 다르고, 가장 많은 곳은 온전한 색이다', () => {
    expect(heatOf(0, 90)).toBe(0);
    expect(heatOf(1, 9_000)).toBeGreaterThan(0.1);
    expect(heatOf(90, 90)).toBe(1);
    expect(heatOf(0, 0)).toBe(0);
  });

  test('타일은 짙은 쪽과 옅은 쪽 둘로만 칠하고, 옅은 쪽은 많을수록 짙다', () => {
    expect(tileHeatOf(90, 90)).toEqual({ full: true, strength: 1 });
    expect(tileHeatOf(0, 90)).toEqual({ full: false, strength: 0 });
    const [few, more] = [tileHeatOf(5, 90), tileHeatOf(30, 90)];
    expect([few.full, more.full]).toEqual([false, false]);
    expect(few.strength).toBeLessThan(more.strength);
    expect(more.strength).toBeLessThanOrEqual(1);
  });
});

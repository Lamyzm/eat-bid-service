import { describe, expect, test } from 'bun:test';

import { mapStepOf, tileHeatOf } from './heat';

describe('건수의 짙기', () => {
  test('지도에서 0건은 칠하지 않고, 1건은 0건과 다르고, 가장 많은 곳은 가장 짙다', () => {
    expect(mapStepOf(0, 200)).toBe(0);
    expect(mapStepOf(1, 9_000)).toBe(1);
    expect(mapStepOf(200, 200)).toBe(4);
    expect(mapStepOf(0, 0)).toBe(0);
  });

  test('지도의 색은 가장 많은 시도에 견준 네 단계다', () => {
    expect([49, 50, 89, 90, 139, 140].map((count) => mapStepOf(count, 200))).toEqual([
      1, 2, 2, 3, 3, 4
    ]);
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

import { describe, expect, test } from 'bun:test';

import { hazeAlpha } from './plot-haze';

describe('전국 낙찰 옅은 점의 불투명도', () => {
  test('점이 성기면 가장 진하게(0.32) 그려 점 하나도 눈에 보인다', () => {
    expect(hazeAlpha(300, 1200, 440)).toBe(0.32);
  });

  test('점이 몰리면 점 하나를 옅게 하되 0.08 아래로는 내리지 않는다', () => {
    const dense = hazeAlpha(20_000, 1200, 440);
    expect(dense).toBeLessThan(0.32);
    expect(dense).toBeGreaterThanOrEqual(0.08);
  });

  test('같은 점 수라도 넓은 판에서는 덜 옅어진다', () => {
    expect(hazeAlpha(20_000, 2400, 900)).toBeGreaterThan(hazeAlpha(20_000, 1200, 440));
  });
});

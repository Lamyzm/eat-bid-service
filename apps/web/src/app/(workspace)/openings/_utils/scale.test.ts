import { describe, expect, test } from 'bun:test';

import { floorScale, floorTicks, gapScale } from './scale';

describe('하루 그림의 눈금', () => {
  test('높은 값일수록 위에 서고 끝을 넘는 값은 끝줄에 모인다', () => {
    const heights = [103, 100, 95, 92, 90, 88, 87, 70].map((percent) => floorScale(90, percent));
    expect(heights).toEqual(heights.toSorted((left, right) => left - right));
    expect(heights[0]).toBe(0);
    expect(heights.at(-1)).toBe(1);
  });

  test('하한과 같은 값은 차이 눈금의 가운데이고 위아래가 같은 거리다', () => {
    expect(gapScale(0)).toBe(0.5);
    expect(gapScale(0.1) + gapScale(-0.1)).toBeCloseTo(1);
    expect(gapScale(20)).toBe(0);
  });

  test('눈금 글은 하한율 묶음마다 제 값을 쓴다', () => {
    expect(floorTicks(88).map(({ label }) => label)).toEqual([
      '100% 이상',
      '91%',
      '86%',
      '87%',
      '88%',
      '89%',
      '90%',
      '85% 이하'
    ]);
  });
});

import { describe, expect, test } from 'bun:test';

import { FIXTURE_SIDOS } from '@/app/(workspace)/home/__fixtures__/national-regions';

import { sidoSpot } from './sido-spots';

describe('시도 이름표의 자리', () => {
  test('열여섯 시도가 모두 지도 틀 안의 저마다 다른 자리에 선다', () => {
    const spots = FIXTURE_SIDOS.map(({ shapeKeys }) => sidoSpot(shapeKeys));
    expect(spots).toHaveLength(16);
    for (const spot of spots) {
      expect(spot?.left).toBeGreaterThan(0);
      expect(spot?.left).toBeLessThan(100);
      expect(spot?.top).toBeGreaterThan(0);
      expect(spot?.top).toBeLessThan(100);
    }
    expect(new Set(spots.map((spot) => `${spot?.left} ${spot?.top}`)).size).toBe(16);
  });

  test('도형이 여럿인 시도는 넓은 쪽에, 도형을 모르는 시도는 아무 데도 서지 않는다', () => {
    expect(sidoSpot(['gwangju', 'south-jeolla'])).toEqual(sidoSpot(['south-jeolla']));
    expect(sidoSpot([])).toBeNull();
  });
});

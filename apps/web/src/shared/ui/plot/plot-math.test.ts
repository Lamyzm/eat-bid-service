import { describe, expect, test } from 'bun:test';

import { nearestPoint } from './nearest-point';
import { linearScale, logScale } from './scale';

describe('그림 눈금', () => {
  test('선형 눈금은 값과 화면 좌표를 서로 옮긴다', () => {
    const scale = linearScale([-0.05, 0.3], [0, 700]);
    expect(scale.toPixel(-0.05)).toBe(0);
    expect(scale.toPixel(0.3)).toBeCloseTo(700);
    expect(scale.toValue(350)).toBeCloseTo(0.125);
  });

  test('값이 하나뿐인 범위는 가운데에 두고 NaN을 내지 않는다', () => {
    const scale = linearScale([5, 5], [0, 100]);
    expect(scale.toPixel(5)).toBe(50);
    expect(scale.toValue(10)).toBe(5);
  });

  test('로그 눈금은 열 배마다 같은 거리이고 0 이하 범위는 거절한다', () => {
    const scale = logScale([1_000_000, 100_000_000], [0, 200]);
    expect(scale.toPixel(10_000_000)).toBeCloseTo(100);
    expect(scale.toValue(100)).toBeCloseTo(10_000_000);
    expect(() => logScale([0, 10], [0, 1])).toThrow();
  });
});

describe('가장 가까운 점', () => {
  const points = [
    { id: 'a', x: 10, y: 10 },
    { id: 'b', x: 50, y: 10 },
    { id: 'c', x: 50, y: 10 }
  ];

  test('포인터에서 가장 가까운 점 하나를 고르고 같은 거리면 먼저 온 점이다', () => {
    expect(nearestPoint(points, 12, 11)?.id).toBe('a');
    expect(nearestPoint(points, 49, 10)?.id).toBe('b');
  });

  test('반경보다 멀면 점을 고르지 않는다', () => {
    expect(nearestPoint(points, 200, 200, 24)).toBeNull();
    expect(nearestPoint([], 0, 0)).toBeNull();
  });
});

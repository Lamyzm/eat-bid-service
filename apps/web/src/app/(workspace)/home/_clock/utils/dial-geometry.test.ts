import { describe, expect, test } from 'bun:test';

import {
  beadRadius,
  dialAngle,
  dialPoint,
  dialRange,
  dialShare,
  nearestHour,
  RING_RADIUS
} from './dial-geometry';

const day = { from: 8, to: 15 } as const;

describe('개찰 다이얼의 자리', () => {
  test('8시부터 15시까지 270도에 펴고 가운데 시각이 위를 가리킨다', () => {
    expect(dialAngle(8, day)).toBe(-135);
    expect(dialAngle(15, day)).toBe(135);
    expect(dialAngle(11.5, day)).toBe(0);
    expect(dialPoint(0, RING_RADIUS)).toEqual({ x: 200, y: 22 });
  });

  test('고리의 채움은 처음 시각에서 0, 마지막 시각에서 1이다', () => {
    expect([8, 11.5, 15].map((hour) => dialShare(hour, day))).toEqual([0, 0.5, 1]);
  });

  test('지금이 고리 밖의 시각이면 끝에 멈춘다', () => {
    expect(dialAngle(6, day)).toBe(-135);
    expect(dialAngle(20, day)).toBe(135);
  });

  test('이른 아침이나 저녁에 개찰하는 공고가 있으면 고리를 넓힌다', () => {
    expect(dialRange([])).toEqual({ from: 8, to: 15 });
    expect(dialRange([{ hour: 7 }, { hour: 17 }])).toEqual({ from: 7, to: 17 });
  });

  test('바늘을 끌면 가장 가까운 시간대에 붙는다', () => {
    const hours = [9, 11, 14];
    expect(nearestHour(dialPoint(dialAngle(11.4, day), 90), hours, day)).toBe(11);
    expect(nearestHour(dialPoint(dialAngle(13, day), 90), hours, day)).toBe(14);
    // 고리가 끊긴 아래쪽을 지나면 가까운 끝으로 간다.
    expect(nearestHour({ x: 210, y: 380 }, hours, day)).toBe(14);
    expect(nearestHour({ x: 190, y: 380 }, hours, day)).toBe(9);
  });

  test('구슬은 건수가 늘면 커지고 옆 시간대를 덮기 전에 멈춘다', () => {
    expect(beadRadius(1)).toBeLessThan(beadRadius(23));
    expect(beadRadius(400)).toBe(34);
  });
});

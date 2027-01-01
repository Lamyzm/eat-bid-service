import { describe, expect, test } from 'bun:test';

import {
  beadRadius,
  beadSpace,
  dialAngle,
  dialArc,
  dialPlace,
  dialRange,
  labelPlace,
  nearestHour
} from './dial-geometry';

const day = { from: 9, to: 17 } as const;

/** 가운데에서 그 시각 쪽으로 나간 자리다. */
const toward = (hour: number) => {
  const radian = (dialAngle(hour, day) * Math.PI) / 180;
  return { x: Math.sin(radian) * 90, y: -Math.cos(radian) * 90 };
};

describe('시계 다이얼의 자리', () => {
  test('9시부터 17시까지 260도에 펴고 가운데 시각이 위를 가리킨다', () => {
    expect(dialAngle(9, day)).toBe(-130);
    expect(dialAngle(17, day)).toBe(130);
    expect(dialAngle(13, day)).toBe(0);
    expect(dialPlace(0)).toEqual({
      left: 'calc(50% + 0 * (50% + 0rem))',
      top: 'calc(50% - 1 * (50% + 0rem))'
    });
    expect(dialArc(-90, 90)).toBe('M0 100A100 100 0 0 1 200 100');
  });

  test('지금이 고리 밖의 시각이면 끝에 멈춘다', () => {
    expect(dialAngle(6, day)).toBe(-130);
    expect(dialAngle(20, day)).toBe(130);
  });

  test('이른 아침이나 저녁에 개찰하는 공고가 있으면 고리를 넓힌다', () => {
    expect(dialRange([])).toEqual({ from: 9, to: 17 });
    expect(dialRange([{ hour: 7 }, { hour: 19 }])).toEqual({ from: 7, to: 19 });
  });

  test('바늘을 끌면 가장 가까운 시간대에 붙는다', () => {
    const hours = [10, 12, 15];
    expect(nearestHour(toward(12.4), hours, day)).toBe(12);
    expect(nearestHour(toward(14), hours, day)).toBe(15);
    // 고리가 끊긴 아래쪽을 지나면 가까운 끝으로 간다.
    expect(nearestHour({ x: 10, y: 180 }, hours, day)).toBe(15);
    expect(nearestHour({ x: -10, y: 180 }, hours, day)).toBe(10);
  });

  test('구슬은 건수가 늘면 커지고, 시각이 많아 촘촘하면 더 일찍 멈춘다', () => {
    expect(beadRadius(1, day)).toBe('min(1rem, 12.3125cqw)');
    expect(beadRadius(6, day)).toBe('min(1.625rem, 12.3125cqw)');
    expect(beadRadius(400, day)).toBe('min(2.125rem, 12.3125cqw)');
    expect(beadRadius(1, { from: 7, to: 19 })).toBe('min(1rem, 8.2699cqw)');
  });

  test('접힌 칸의 구슬은 고리의 폭을 따라 커지고, 누를 자리는 옆 구슬의 가운데에서 멈춘다', () => {
    expect(beadRadius(4, day, 'face')).toBe('min(max(0.8125rem, 6.44cqw), 9.5cqw)');
    expect(beadRadius(100, day, 'face')).toBe('min(max(0.8125rem, 15.4cqw), 9.5cqw)');
    expect(beadSpace(day)).toBe(27.9829);
  });

  test('시각 글은 구슬 바깥에 서고 공고가 없으면 고리에 붙는다', () => {
    expect(labelPlace(0, 6, day).top).toBe(
      'calc(50% - 1 * (50% + min(1.625rem, 12.3125cqw) + 0.8125rem))'
    );
    expect(labelPlace(0, 0, day).top).toBe('calc(50% - 1 * (50% + 1.125rem))');
  });
});

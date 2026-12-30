import { describe, expect, test } from 'bun:test';

import { kst } from '@/app/(workspace)/home/__fixtures__/notices';
import { hourGap, hourOfNow, hourRange, hoursIn, hourShare } from './hour-line';

describe('가로 시각 줄의 자리', () => {
  test('9시부터 17시까지이고 그 밖에 개찰하는 공고가 있으면 넓힌다', () => {
    expect(hourRange([])).toEqual({ from: 9, to: 17 });
    expect(hourRange([8, 14, 18])).toEqual({ from: 8, to: 18 });
    expect(hoursIn({ from: 9, to: 12 })).toEqual([9, 10, 11, 12]);
  });

  test('줄의 양 끝이 0과 1이고 줄 밖의 시각은 끝에 멈춘다', () => {
    const range = { from: 9, to: 17 };
    expect([7, 9, 13, 17, 20].map((hour) => hourShare(hour, range))).toEqual([0, 0, 0.5, 1, 1]);
  });

  test('구슬이 누르는 폭은 가장 가까운 이웃까지이고, 이웃이 멀거나 없으면 두 시간이다', () => {
    const taken = [9, 10, 14, 16];
    expect(taken.map((hour) => hourGap(hour, taken))).toEqual([1, 1, 2, 2]);
    expect(hourGap(11, [11])).toBe(2);
  });

  test('지금은 오늘에만 있다', () => {
    const now = Date.parse(kst(10, 30));
    expect(hourOfNow('2026-11-23', now)).toBe(10.5);
    expect(hourOfNow('2026-11-24', now)).toBeNull();
  });
});

import { describe, expect, test } from 'bun:test';

import { laneDays, laneY, lanesOf, levelOf } from './value-lanes';

describe('점 그림을 접는 줄', () => {
  test('공고가 많으면 줄을 늘려 공고마다 0.4375rem 넘는 자리를 지킨다', () => {
    for (const [notices, width] of [
      [66, 62.5],
      [360, 62.5],
      [600, 93.75],
      [600, 18.75]
    ] as const) {
      const { count, perLane } = lanesOf(notices, width);
      expect(count * perLane).toBeGreaterThanOrEqual(notices);
      expect(width / perLane).toBeGreaterThanOrEqual(0.4375);
    }
    expect(lanesOf(66, 62.5).count).toBe(1);
    expect(lanesOf(0, 62.5)).toEqual({ count: 1, perLane: 1 });
  });

  test('비싼 값이 위에 서고 하한은 언제나 같은 자리다', () => {
    const at = [2, 0.1, 0, -0.1, -2].map((gap) => laneY(levelOf(gap)));
    expect(at).toEqual(at.toSorted((left, right) => left - right));
    expect(levelOf(0)).toBe(0);
    expect(levelOf(9)).toBe(1);
  });

  test('줄마다 처음과 마지막 개찰일을 한국 날짜로 적는다', () => {
    const notices = ['2026-12-01T02:00:00Z', '2026-12-07T15:30:00Z', '2026-12-09T02:00:00Z'].map(
      (openedAt) => ({ openedAt })
    );
    expect(laneDays(notices, { count: 2, perLane: 2 })).toEqual(['12.1~12.8', '12.9']);
  });
});

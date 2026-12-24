import { describe, expect, test } from 'bun:test';

import { FLIGHT_TIME, planFlight, stopOf, stopsAt, type FlightStop } from './flight';

const stop = (key: string, x: number, color = '옅은 색'): FlightStop => ({
  key,
  x,
  y: 0,
  radius: 4,
  color,
  opacity: 1
});

describe('등수 점의 길', () => {
  test('두 곳에 다 보이는 업체는 제 이름 옆까지 가고 끝나는 때에 모두 도착한다', () => {
    const moves = planFlight(
      [stop('a', 0), stop('b', 10)],
      [stop('b', 200, '짙은 색'), stop('a', 100, '짙은 색')]
    );
    expect(stopsAt(moves, 0).map(({ key, x }) => [key, x])).toEqual([
      ['a', 0],
      ['b', 10]
    ]);
    expect(stopsAt(moves, FLIGHT_TIME).map(({ key, x, tint }) => [key, x, tint])).toEqual([
      ['a', 100, 1],
      ['b', 200, 1]
    ]);
  });

  test('명단 화면 밖의 업체는 제자리에서 옅어지고, 돌아올 때는 제자리에서 나타난다', () => {
    const leaving = stopsAt(planFlight([stop('a', 30)], []), FLIGHT_TIME)[0];
    expect([leaving?.x, leaving?.opacity]).toEqual([30, 0]);
    const coming = planFlight([], [stop('a', 30)]);
    expect(stopsAt(coming, 0)[0]?.opacity).toBe(0);
    expect(stopsAt(coming, FLIGHT_TIME)[0]?.opacity).toBe(1);
  });

  test('중간에 끊으면 지금 보이는 자리와 색에서 새 길을 떠난다', () => {
    const middle = stopsAt(planFlight([stop('a', 0)], [stop('a', 100, '짙은 색')]), 200)[0]!;
    expect(middle.x).toBeGreaterThan(0);
    expect(middle.x).toBeLessThan(100);
    const again = stopsAt(planFlight([stopOf(middle)], [stop('a', 0)]), 0)[0]!;
    expect(again.x).toBe(middle.x);
    expect(again.color).toBe('짙은 색');
  });
});

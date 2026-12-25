import { describe, expect, test } from 'bun:test';

import { figures } from '@/app/(workspace)/home/__fixtures__/home';

import { dayGrid, dayRuns, dotCenter, DOT_SIZE, monthDots } from './dots';
import { monthTotal, type MonthDays } from './month-results';
import { waffleMarks } from './waffle';

const day = (date: string, won: number, aboveFloor: number, belowFloor: number, failed = 0) => ({
  day: date,
  figures: figures({
    entered: won + aboveFloor + belowFloor + failed,
    won,
    aboveFloor,
    belowFloor,
    failed
  })
});

const DAYS: MonthDays = [
  day('2026-12-01', 1, 2, 0),
  day('2026-12-02', 0, 0, 3, 2),
  day('2026-12-03', 2, 1, 4)
];

describe('이번 달 공고의 점', () => {
  test('칸의 네모 그림과 같은 차례로 늘어서서 몇째 네모가 어느 날로 가는지 어긋나지 않는다', () => {
    const month = figures({ entered: 15, won: 3, aboveFloor: 3, belowFloor: 7, failed: 2 });
    expect(monthDots(DAYS).map(({ mark }) => mark)).toEqual([...waffleMarks(month)]);
  });

  test('날마다 결과가 정해진 공고 수만큼 점이 모이고 자리가 겹치지 않는다', () => {
    const dots = monthDots(DAYS);
    expect(dots).toHaveLength(monthTotal(DAYS).opened);
    for (const [date, count] of [
      ['2026-12-01', 3],
      ['2026-12-02', 3],
      ['2026-12-03', 7]
    ] as const)
      expect(
        dots
          .filter((dot) => dot.day === date)
          .map(({ nth }) => nth)
          .toSorted((left, right) => left - right)
      ).toEqual(Array.from({ length: count }, (_, index) => index));
  });

  test('하루 안에서는 낙찰부터 모이고 없는 결과는 빠진다', () => {
    expect(dayRuns(DAYS[2]!.figures)).toEqual([
      { mark: 'won', start: 0, count: 2 },
      { mark: 'above', start: 2, count: 1 },
      { mark: 'below', start: 3, count: 4 }
    ]);
    expect(dayRuns(DAYS[1]!.figures)).toEqual([{ mark: 'below', start: 0, count: 3 }]);
  });
});

describe('달력 하루의 점 묶음', () => {
  test('가장 많은 날의 점도 다 들어가는 격자를 모든 날이 함께 쓴다', () => {
    for (const most of [1, 9, 10, 27, 54, 120]) {
      const grid = dayGrid([day('2026-12-01', 0, 1, 0), day('2026-12-02', 0, 0, most)])!;
      expect(grid.columns * grid.rows).toBeGreaterThanOrEqual(most);
      const [x, y] = dotCenter(grid, most - 1);
      expect(x).toBeLessThanOrEqual(grid.columns - 1 + DOT_SIZE / 2);
      expect(y).toBeLessThanOrEqual(grid.rows - 1 + DOT_SIZE / 2);
    }
  });

  test('셀 공고가 없거나 하루가 120건을 넘는 달은 점으로 그리지 않는다', () => {
    expect(dayGrid([])).toBeNull();
    expect(dayGrid([day('2026-12-01', 0, 0, 0, 2)])).toBeNull();
    expect(dayGrid([day('2026-12-01', 0, 0, 121)])).toBeNull();
  });
});

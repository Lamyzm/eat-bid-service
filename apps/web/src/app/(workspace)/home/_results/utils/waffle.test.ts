import { describe, expect, test } from 'bun:test';

import { figures } from '@/app/(workspace)/home/__fixtures__/home';
import { filledPlaces, WAFFLE_RATIOS, waffleGrid, waffleLayout, waffleMarks } from './waffle';

describe('이번 달 공고 네모 그림', () => {
  test('공고 하나에 칸 하나씩, 낙찰·하한 위·하한미달 차례로 채운다', () => {
    expect(
      waffleMarks(figures({ entered: 6, won: 1, aboveFloor: 2, belowFloor: 2, failed: 1 }))
    ).toEqual(['won', 'above', 'above', 'below', 'below']);
  });

  test('새 결과가 오면 늘어난 결과의 끝 칸만 고르고, 밀린 칸과 줄어든 결과는 고르지 않는다', () => {
    const before = figures({ won: 2, aboveFloor: 3, belowFloor: 4 });
    const places = (after: Parameters<typeof figures>[0]) => [
      ...filledPlaces(before, figures(after))
    ];
    expect(places({ won: 3, aboveFloor: 3, belowFloor: 4 })).toEqual([2]);
    expect(places({ won: 2, aboveFloor: 5, belowFloor: 5 })).toEqual([6, 5, 11]);
    expect(places({ won: 3, aboveFloor: 2, belowFloor: 4 })).toEqual([2]);
    expect(places({ won: 2, aboveFloor: 3, belowFloor: 4 })).toEqual([]);
  });

  test('자리의 비에 맞춰 칸이 가장 커지는 열 수를 고른다', () => {
    expect(waffleGrid(66, 1)).toEqual({ columns: 9, rows: 8 });
    expect(waffleGrid(4, 1)).toEqual({ columns: 2, rows: 2 });
    expect(waffleGrid(3, 9)).toEqual({ columns: 3, rows: 1 });
  });

  test('마지막 줄에 몇 개만 남지 않게 줄 수를 지키며 열을 줄인다', () => {
    expect(waffleGrid(109, 5.3)).toEqual({ columns: 24, rows: 5 });
    for (let count = 40; count <= 420; count += 1)
      for (const ratio of WAFFLE_RATIOS.filter((ratio) => ratio >= 260 && ratio <= 920)) {
        const { columns, rows } = waffleGrid(count, ratio / 100);
        expect((count - (rows - 1) * columns) / columns).toBeGreaterThanOrEqual(0.4);
      }
  });

  test('칸은 모자라지 않는다', () => {
    for (const count of [1, 7, 23, 66, 141, 320])
      for (const ratio of [1, 3, 9]) {
        const { columns, rows } = waffleGrid(count, ratio);
        expect(columns * rows).toBeGreaterThanOrEqual(count);
      }
  });

  test('네모 하나가 늘어도 열과 줄이 그대로면 그림을 새로 세우지 않고, 줄이 바뀌면 새로 세운다', () => {
    const keys = Array.from({ length: 40 }, (_, index) => waffleLayout(61 + index).key);
    expect(new Set(keys).size).toBeLessThan(keys.length);
    expect(waffleLayout(60).key).not.toBe(waffleLayout(120).key);
    expect(waffleLayout(60).variables['--c100']).toBe(waffleGrid(60, 1).columns);
    expect([200, 201].map((count) => waffleLayout(count).isDense)).toEqual([false, true]);
  });

  test('자리 비의 이웃한 두 단계는 칸이 옆으로 늘어도 되는 1.3배 안이다', () => {
    const steps = WAFFLE_RATIOS.slice(1).map((ratio, index) => ratio / WAFFLE_RATIOS[index]!);
    expect(Math.max(...steps)).toBeLessThan(1.3);
    expect(Math.min(...steps)).toBeGreaterThan(1);
  });
});

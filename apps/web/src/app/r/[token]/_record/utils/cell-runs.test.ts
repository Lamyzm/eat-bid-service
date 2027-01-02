import { describe, expect, it } from 'bun:test';

import { cellPaths, rowsOf } from './cell-runs';

/** path의 선마다 [첫 칸, 줄, 칸 수]다. */
function runsOf(path: string) {
  return [...path.matchAll(/M([\d.]+) ([\d.]+)h([\d.]+)/gu)].map(([, x, y, width]) => [
    Math.floor(Number(x)),
    Math.floor(Number(y)),
    Math.round(Number(width) + 0.2)
  ]);
}

describe('공고 한 칸 그림', () => {
  it('종류가 바뀌는 자리와 줄이 바뀌는 자리에서만 선을 끊는다', () => {
    const paths = cellPaths(
      [
        { kind: 'awarded', count: 2 },
        { kind: 'above-floor', count: 5 },
        { kind: 'below-floor', count: 1 }
      ],
      { columns: 4, rows: 2, fill: 'down' }
    );
    expect(paths.map(({ kind, path }) => [kind, runsOf(path)])).toEqual([
      ['awarded', [[0, 0, 2]]],
      [
        'above-floor',
        [
          [2, 0, 2],
          [0, 1, 3]
        ]
      ],
      ['below-floor', [[3, 1, 1]]]
    ]);
  });

  it('아래에서 쌓는 그림은 줄 수가 달라도 바닥이 같다', () => {
    const grid = { columns: 4, rows: 3, fill: 'up' } as const;
    const [low] = cellPaths([{ kind: 'above-floor', count: 2 }], grid);
    const [high] = cellPaths([{ kind: 'above-floor', count: 9 }], grid);
    expect(runsOf(low?.path ?? '')).toEqual([[0, 2, 2]]);
    expect(runsOf(high?.path ?? '').map(([, row]) => row)).toEqual([2, 1, 0]);
  });

  it('한 건도 없는 종류는 그리지 않는다', () => {
    expect(
      cellPaths([{ kind: 'awarded', count: 0 }], { columns: 4, rows: 0, fill: 'down' })
    ).toEqual([]);
    expect(rowsOf(0, 4)).toBe(0);
    expect(rowsOf(9, 4)).toBe(3);
  });

  it('칸의 수는 공고 수와 같다', () => {
    const paths = cellPaths(
      [
        { kind: 'awarded', count: 3 },
        { kind: 'above-floor', count: 151 },
        { kind: 'below-floor', count: 142 }
      ],
      { columns: 42, rows: 8, fill: 'down' }
    );
    const cells = paths.map(({ path }) =>
      runsOf(path).reduce((sum, [, , count]) => sum + (count ?? 0), 0)
    );
    expect(cells).toEqual([3, 151, 142]);
  });
});

import { describe, expect, test } from 'bun:test';

import { SQUARES_BOX, squaresHeight, squaresPath } from './count-squares';

const corners = (path: string) =>
  [...path.matchAll(/M([\d.]+) ([\d.]+)h([\d.]+)/gu)].map(([, x, y, side]) => ({
    right: Number(x) + Number(side),
    bottom: Number(y) + Number(side)
  }));

describe('건수 네모', () => {
  test.each([1, 7, 30, 180, 900])('%i건을 모두 정한 넓이 안에 놓는다', (count) => {
    const squares = corners(squaresPath(count));
    expect(squares).toHaveLength(count);
    for (const { right, bottom } of squares) {
      expect(right).toBeLessThanOrEqual(SQUARES_BOX.width + 0.05);
      expect(bottom).toBeLessThanOrEqual(squaresHeight(count) + 0.05);
    }
  });

  test('0건이면 아무것도 그리지 않는다', () => {
    expect(squaresPath(0)).toBe('');
    expect(squaresHeight(0)).toBe(0);
  });
});

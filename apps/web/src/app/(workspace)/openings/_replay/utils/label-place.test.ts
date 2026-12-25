import { describe, expect, test } from 'bun:test';

import { spotFor, type Anchor, type Ground, type Obstacle } from './label-place';

const ANCHOR: Anchor = { key: 'mine', x: 200, y: 200, radius: 8, width: 100, height: 20 };
const FLOOR_AT = 230;
const FLOOR: Obstacle = { x: 0, y: FLOOR_AT - 1, width: 400, height: 2, isLine: true };

const ground = (obstacles: readonly Obstacle[], over: Partial<Ground> = {}): Ground => ({
  bounds: { x: 0, y: 0, width: 400, height: 400 },
  obstacles,
  dots: [],
  unit: 1,
  ...over
});

const isApart = (left: Obstacle, right: Obstacle) =>
  left.x + left.width <= right.x ||
  right.x + right.width <= left.x ||
  left.y + left.height <= right.y ||
  right.y + right.height <= left.y;

describe('이름표가 설 자리', () => {
  test('비어 있으면 점의 바로 오른쪽에 선다', () => {
    expect(spotFor(ANCHOR, ground([]))).toEqual({
      rect: { x: 214, y: 190, width: 100, height: 20 },
      covers: false,
      cost: 0
    });
  });

  test('먼저 선 이름표가 있으면 덮지 않는 자리로 비킨다', () => {
    const placed = { x: 210, y: 180, width: 110, height: 40 };
    const { rect, covers } = spotFor(ANCHOR, ground([placed]));
    expect(covers).toBe(false);
    expect(isApart(rect, placed)).toBe(true);
  });

  test('하한선의 제 쪽이 비어 있으면 선을 넘지 않는다', () => {
    const near = { ...ANCHOR, within: { above: FLOOR_AT - 3 } };
    const { rect } = spotFor(near, ground([FLOOR]));
    expect(rect.y + rect.height).toBeLessThanOrEqual(FLOOR_AT - 3);
  });

  test('제 쪽에서는 다른 이름표를 덮을 수밖에 없으면 하한선의 반대쪽에 선다', () => {
    const near = { ...ANCHOR, within: { above: FLOOR_AT - 3 } };
    const above = { x: 0, y: 0, width: 400, height: 212 };
    const { rect, covers } = spotFor(near, ground([above, FLOOR]));
    expect(covers).toBe(false);
    expect(rect.y).toBeGreaterThan(FLOOR_AT);
  });

  test('회색 점이 몰린 쪽을 피한다', () => {
    const dots = Array.from({ length: 12 }, (_, index) => [218 + index * 8, 200] as const);
    const { rect } = spotFor(ANCHOR, ground([], { dots }));
    expect(
      dots.some(([x, y]) => x > rect.x && x < rect.x + 100 && y > rect.y && y < rect.y + 20)
    ).toBe(false);
  });

  test('어디에 서도 덮으면 덮는다고 알린다', () => {
    const all = { x: 0, y: 0, width: 400, height: 400 };
    expect(spotFor(ANCHOR, ground([all])).covers).toBe(true);
  });
});

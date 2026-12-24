import { describe, expect, test } from 'bun:test';

import { between, departing, isMoving, settledDot, type DotTarget } from './moving-dots';

const mine: DotTarget = { auctionId: '1', level: 0.8, look: 'mine', trace: 0 };
const replay: DotTarget = { auctionId: '1', level: 0.2, look: 'won', trace: 1 };

describe('옮겨 가는 점', () => {
  test('처음 보이는 점과 값이 그대로인 점은 움직이지 않는다', () => {
    expect(isMoving(departing(undefined, mine), mine)).toBe(false);
    expect(isMoving(departing(settledDot(mine), mine), mine)).toBe(false);
  });

  test('다 옮기면 새 자리와 새 색이다', () => {
    const start = departing(settledDot(mine), replay);
    expect(isMoving(start, replay)).toBe(true);
    expect(between(start, replay, 1)).toEqual({ ...replay, from: 'mine', blend: 1 });
  });

  test('옮기는 중에 되돌리면 그때 보이던 자리에서 이어진다', () => {
    const halfway = between(departing(settledDot(mine), replay), replay, 0.4);
    const back = departing(halfway, mine);
    expect(between(back, mine, 0).level).toBe(halfway.level);
    expect(between(back, mine, 0).trace).toBe(halfway.trace);
    expect(between(back, mine, 1).level).toBe(mine.level);
  });
});

import { describe, expect, test } from 'bun:test';

import { keyboardOrder, pastPlotModel } from './past-plot';
import type { PastRow } from './past-view';

function row(auctionId: string, at: number, gapPp: string, isThis = false): PastRow {
  return {
    auctionId,
    at,
    dateText: '',
    baseText: '',
    floorText: '',
    winningText: '',
    gapPp,
    gapText: '',
    bidderText: '',
    winnerName: null,
    winnerMine: null,
    sameFloorRate: true,
    nearBase: true,
    recent: true,
    marks: {},
    isThis
  };
}

describe('지난 낙찰 점 그림 좌표', () => {
  const model = pastPlotModel({
    width: 600,
    from: 0,
    to: 100,
    monthTicks: [],
    rows: [row('1', 10, '0.0250'), row('2', 50, '0.4500'), row('3', 90, '0.1000', true)],
    area: [{ id: '9', at: 30, gapPp: '0.0500' }],
    medianPp: '0.0250'
  });

  test('+0.3%p를 넘는 점은 그리지 않고 건수로 센다', () => {
    expect(model.overflowCount).toBe(1);
    expect(model.dots.map((dot) => dot.id)).toEqual(['area-9', '1', '3']);
  });

  test('하한선 위 점은 하한선보다 위에 놓인다', () => {
    const dot = model.dots.find((item) => item.id === '1');
    expect(dot !== undefined && dot.y < model.floorY).toBe(true);
    expect(model.medianY).toBe(dot?.y ?? null);
  });

  test('키보드 순서는 지역 점을 빼고 시각 순이다', () => {
    expect(keyboardOrder(model.dots).map((dot) => dot.id)).toEqual(['1', '3']);
  });
});

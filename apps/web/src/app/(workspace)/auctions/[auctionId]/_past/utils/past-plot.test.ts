import { describe, expect, test } from 'bun:test';

import { keyboardOrder, pastPlotModel, pastTopPp } from './past-plot';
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

  test('세로 위 끝은 이 학교 점이 다 들어가는 가장 낮은 칸으로 늘어 점을 하나도 빼지 않는다', () => {
    expect(pastTopPp(['0.0250', '0.4500', '0.1000'])).toBe(0.6);
    expect(model.levels.map((level) => level.label)).toEqual(['+0.2', '+0.4', '+0.6']);
    expect(model.overflowCount).toBe(0);
    expect(model.dots.map((dot) => dot.id)).toEqual(['area-9', '1', '2', '3']);
  });

  test('하한선 가까이 몰린 학교는 +0.3%p 칸을 쓰고 3%p를 넘는 점만 건수로 센다', () => {
    expect(pastTopPp(['0.0250', '0.1000'])).toBe(0.3);
    expect(pastTopPp([])).toBe(0.3);
    const far = pastPlotModel({
      width: 600,
      from: 0,
      to: 100,
      monthTicks: [],
      rows: [row('1', 10, '1.4000'), row('2', 50, '3.5000')],
      area: [],
      medianPp: null
    });
    expect(far.overflowCount).toBe(1);
    expect(far.dots.map((dot) => dot.id)).toEqual(['1']);
  });

  test('하한선 위 점은 하한선보다 위에 놓인다', () => {
    const dot = model.dots.find((item) => item.id === '1');
    expect(dot !== undefined && dot.y < model.floorY).toBe(true);
    expect(model.medianY).toBe(dot?.y ?? null);
  });

  test('키보드 순서는 지역 점을 빼고 시각 순이다', () => {
    expect(keyboardOrder(model.dots).map((dot) => dot.id)).toEqual(['1', '2', '3']);
  });
});

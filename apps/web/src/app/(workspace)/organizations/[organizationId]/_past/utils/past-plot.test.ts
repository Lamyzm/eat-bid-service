import { describe, expect, test } from 'bun:test';

import type { PastRow } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { pastPlotModel } from './past-plot';

const DAY = 86_400_000;
const MONTH = 30 * DAY;

function row(id: string, at: number, gapPp: string, dateText = `d${at}`): PastRow {
  return {
    auctionId: id,
    href: `/auctions/${id}` as PastRow['href'],
    at,
    dateText,
    title: '공고',
    bidNo: null,
    base: 10_000_000,
    baseText: '10,000,000원',
    bidders: 10,
    biddersText: '10곳',
    floorRate: '87.745',
    outcome: 'awarded',
    winningText: '88.000%',
    floorText: '87.745%',
    gapPp,
    gapText: `+${gapPp}%p`,
    winnerName: null,
    winnerMine: false,
    recent: true,
    own: {},
    results: {}
  };
}

const ticks = [0, 1, 2, 3].map((index) => ({ at: index * MONTH, label: `${index + 1}월` }));

function model(rows: readonly PastRow[]) {
  return pastPlotModel({
    width: 600,
    from: 0,
    to: 4 * MONTH,
    monthTicks: ticks,
    rows,
    businessId: null,
    showAwards: true,
    medianPp: null,
    top: 0.3
  });
}

describe('학교 지난 공고 점 그림 모델(pastPlotModel)', () => {
  test('세로 눈금 글에 %p 단위를 붙인다', () => {
    expect(model([row('1', DAY, '0.1')]).levels.map((level) => level.label)).toEqual([
      '+0.1%p',
      '+0.2%p',
      '+0.3%p'
    ]);
  });

  test('같은 날 개찰한 점은 옆으로 벌려 겹치지 않게 한다', () => {
    const rows = [row('a', DAY, '0.1', '01-02'), row('b', DAY, '0.1', '01-02')];
    const [left, right] = model(rows).dots;
    expect(left?.y).toBe(right?.y);
    expect(Math.abs((right?.x ?? 0) - (left?.x ?? 0))).toBe(5);
  });
});

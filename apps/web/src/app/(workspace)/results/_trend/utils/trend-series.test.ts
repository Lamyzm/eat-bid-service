import { describe, expect, test } from 'bun:test';

import { isPicked, tallest, trendSeries } from './trend-series';

const krw = { amount: '0', currency: 'KRW' as const };
const figures = (entered: number, won: number) => ({
  entered,
  won,
  aboveFloor: 0,
  belowFloor: 0,
  failed: 0,
  unknown: 0,
  rosterPending: 0,
  replay: { kind: 'none' as const }
});
const replayed = (compared: number, replayWon: number) => ({
  compared,
  won: 0,
  wonAmount: krw,
  replayWon,
  replayAmount: krw,
  missed: 0,
  replayWonMissed: 0,
  replayAmountMissed: krw
});
const span = { fromMonth: '2025-11', throughMonth: '2025-12' };
const counted = {
  fromMonth: '2025-11',
  throughMonth: '2025-12',
  months: [
    { month: '2025-11', figures: figures(4, 1) },
    { month: '2025-12', figures: figures(6, 2) }
  ],
  years: [{ ...span, figures: figures(10, 3) }],
  total: { ...span, figures: figures(10, 3) },
  reports: [
    { month: '2025-11', report: { kind: 'issued' as const } },
    { month: '2025-12', report: { kind: 'not-issued' as const } }
  ],
  businesses: [],
  meta: { roundSummaryBuildId: null }
} as unknown as Parameters<typeof trendSeries>[1];
const methods = (['selected', 'k2', 'b0', 'v6'] as const).map((method, index) => ({
  method,
  figures: replayed(5, 4 + index),
  months: [
    { month: '2025-11', figures: replayed(0, 0) },
    { month: '2025-12', figures: replayed(5, 4 + index) }
  ],
  years: [{ ...span, figures: replayed(5, 4 + index) }]
}));

describe('펼친 월별 낙찰의 열', () => {
  test('비교한 공고가 없는 달은 eatbid 숫자가 비고, 있는 달은 방식마다 숫자가 있다', () => {
    const { columns, reported } = trendSeries('month', counted, { methods });
    expect(columns.map(({ label, replay }) => [label, replay])).toEqual([
      ['11월', null],
      ['12월', { compared: 5, won: { selected: 4, k2: 5, b0: 6, v6: 7 } }]
    ]);
    expect([...reported]).toEqual(['2025-11']);
    expect(tallest(columns, 'v6')).toBe(7);
  });

  test('eatbid 추천이 어느 방식인지는 비교한 공고가 있는 달만 안다', () => {
    const { source } = trendSeries('month', counted, {
      methods,
      selectedSource: {
        method: null,
        months: [
          { month: '2025-11', method: null },
          { month: '2025-12', method: 'k2' }
        ]
      }
    });
    expect(source).toEqual({ sole: null, months: [{ month: '2025-12', method: 'k2' }] });
  });

  test('연도별은 해 하나가 한 열이고, 누르면 그해를 고른다', () => {
    const { columns } = trendSeries('year', counted, { methods });
    expect(columns.map(({ label, period }) => [label, period])).toEqual([
      ['2025', { kind: 'year', year: '2025' }]
    ]);
  });

  test('연을 고르면 그해의 달이 모두 짚이고, 전체를 고르면 아무 달도 짚이지 않는다', () => {
    const { columns } = trendSeries('month', counted, { methods });
    expect(columns.every((column) => isPicked(column, { kind: 'year', year: '2025' }))).toBe(true);
    expect(columns.some((column) => isPicked(column, { kind: 'all' }))).toBe(false);
  });
});

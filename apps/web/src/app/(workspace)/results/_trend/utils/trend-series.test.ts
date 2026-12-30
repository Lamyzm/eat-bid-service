import { describe, expect, test } from 'bun:test';

import { isPicked, tallest, trendBars, trendCounts, trendSeries } from './trend-series';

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
const replayed = (compared: number, won: number, replayWon: number) => ({
  compared,
  won,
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
  figures: replayed(5, 1, 4 + index),
  months: [
    { month: '2025-11', figures: replayed(0, 0, 0) },
    { month: '2025-12', figures: replayed(5, 1, 4 + index) }
  ],
  years: [{ ...span, figures: replayed(5, 1, 4 + index) }]
}));

const wins = (replay: number) => ({ compared: 5, actual: 1, replay });

describe('펼친 월별 낙찰의 건수', () => {
  test('넣은 공고 전체의 건수와, 보이는 열에 있는 갈래만 든 그 외의 글을 준다', () => {
    const { total, months } = counted;
    expect(trendCounts('month', counted)).toEqual({ entered: 10, won: 3, others: null });
    const withFailed = {
      ...counted,
      total: { ...total, figures: { ...total.figures, failed: 1 } },
      months: [{ ...months[0]!, figures: { ...figures(4, 1), failed: 1 } }, months[1]!]
    };
    expect(trendCounts('month', withFailed).others).toBe('‘그 외’에는 유찰 공고가 들어가요');
  });
});

describe('펼친 월별 낙찰의 열', () => {
  test('비교한 공고가 없는 달은 비고, 있는 달은 방식마다 그 공고 안에서 센 두 낙찰이 있다', () => {
    const { columns, reported } = trendSeries('month', counted, { methods });
    const none = { selected: null, k2: null, b0: null, v6: null };
    expect(columns.map((column) => [column.label, column.methods])).toEqual([
      ['11월', none],
      ['12월', { selected: wins(4), k2: wins(5), b0: wins(6), v6: wins(7) }]
    ]);
    expect([...reported]).toEqual(['2025-11']);
  });

  test('나란한 두 막대는 같은 공고를 센 수라 넣은 공고 전체의 낙찰이 섞이지 않는다', () => {
    const bars = trendBars(trendSeries('month', counted, { methods }), 'v6');
    expect(bars).toEqual([
      { kind: 'none' },
      { kind: 'pair', wins: { compared: 5, actual: 1, replay: 7 } }
    ]);
    expect(tallest(bars)).toBe(7);
  });

  test('비교한 공고가 구간에 한 건도 없으면 넣은 공고 전체의 실제 낙찰만 세운다', () => {
    const uncompared = methods.map((row) => ({
      ...row,
      figures: replayed(0, 0, 0),
      months: row.months.map(({ month }) => ({ month, figures: replayed(0, 0, 0) }))
    }));
    const bars = trendBars(trendSeries('month', counted, { methods: uncompared }), 'selected');
    expect(bars).toEqual([
      { kind: 'actual', actual: 1 },
      { kind: 'actual', actual: 2 }
    ]);
    expect(tallest(bars)).toBe(2);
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

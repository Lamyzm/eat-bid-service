import { describe, expect, test } from 'bun:test';

import type { AnalysisMonthlyV1Response } from '@/api/analysis';
import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import type { MarketShape } from './bars';
import { presentMonths, schoolWins } from './months';
import { spreadSentence } from './spread';

const empty = { count: 0, mean: null, p10: null, p25: null, p50: null, p75: null, p90: null };
const response = {
  rateBasis: 'base',
  months: [
    { month: '2025-12', from: '2025-12-24', through: '2025-12-31', comparison: empty },
    { month: '2026-01', from: '2026-01-01', through: '2026-01-31', comparison: empty },
    { month: '2026-12', from: '2026-12-01', through: '2026-12-24', comparison: empty }
  ]
} as unknown as AnalysisMonthlyV1Response;
const wonAt = (openedAt: string, floorRate = '90') =>
  ({
    openedAt,
    floorRate,
    win: { party: 'a', name: '가', rate: rateOf('88.6') }
  }) as Round;

describe('달마다의 낙찰률', () => {
  test('덜 찬 첫 달과 마지막 달만 날짜로 적고 해는 바뀌는 달에 적는다', () => {
    const months = presentMonths(response, []);
    expect(months.map(({ head }) => head)).toEqual(['12.24~', '1월', '~12.24']);
    expect(months.map(({ year }) => year)).toEqual(['25년', '26년', null]);
  });

  test('이 학교 낙찰은 한국 날짜의 달에 선다', () => {
    const [december, january] = presentMonths(response, [wonAt('2025-12-31T15:30:00Z')]);
    expect(december?.school).toEqual([]);
    expect(january?.school).toHaveLength(1);
  });

  test('하한율이 다른 이 학교 낙찰은 같은 그림에 세우지 않는다', () => {
    const range = { from: '2026-01-01', to: '2026-12-24' };
    const rounds = [wonAt('2026-03-03T02:00:00Z'), wonAt('2026-03-04T02:00:00Z', '88')];
    expect(schoolWins(rounds, range, '90')).toHaveLength(1);
  });
});

describe('지역 분포의 문장', () => {
  const market: MarketShape = { total: 200, median: '88.7', below: 50, barsOf: () => [] };
  const reference = {
    rate: rateOf('88.5'),
    name: '직전 낙찰',
    than: '직전 낙찰',
    floorRate: '90'
  } as const;

  test('견줄 값보다 낮은 낙찰을 건수와 비율로 말한다', () => {
    expect(spreadSentence(market, reference)).toContain('50건, 25');
    expect(spreadSentence({ ...market, below: 0 }, reference)).toContain('공고는 없어요');
  });

  test('0건이거나 새 답을 기다리는 동안에는 말하지 않는다', () => {
    expect(spreadSentence({ ...market, total: 0 }, reference)).toBeNull();
    expect(spreadSentence({ ...market, below: null }, reference)).toBeNull();
  });
});

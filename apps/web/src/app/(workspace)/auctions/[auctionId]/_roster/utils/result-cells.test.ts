import { describe, expect, test } from 'bun:test';

import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { RosterRow } from '@/app/(workspace)/auctions/[auctionId]/_utils/roster';

import { resultCells, resultTally } from './result-cells';

type Opened = Extract<MyAuctionOutcomeV1Response, { state: 'opened' }>;

const businesses = ['가나푸드', '다라유통', '마바식품', '사아상회', '자차푸드'].map(
  (name, index): OwnBusiness => ({
    businessId: String(index + 1),
    name,
    supplierPartyId: String(index + 91)
  })
);
const bid = (value: string) => ({ rate: { value }, amount: { amount: '7702400.00' } });
const outcome = {
  state: 'opened',
  rows: [
    { businessId: '1', result: 'won', bid: bid('89.670'), rank: { rank: 1 } },
    { businessId: '2', result: 'above-floor', bid: bid('89.804'), rank: { rank: 3 } },
    { businessId: '3', result: 'below-floor', bid: bid('89.500'), rank: null },
    {
      businessId: '4',
      result: 'not-bid',
      bid: null,
      rank: null,
      shownValue: {
        state: 'value',
        value: { rate: { value: '89.7799' }, amount: { amount: '7711000.00' } }
      }
    }
  ]
} as unknown as Opened;
const row = (businessId: string, rate: string, rest: Partial<RosterRow>): RosterRow => ({
  key: businessId,
  party: businessId,
  name: businessId,
  rate: rateOf(rate),
  amount: '7702400',
  place: null,
  low: false,
  won: false,
  businessId,
  ...rest
});
const roster = [
  row('3', '89.500', { low: true }),
  row('1', '89.670', { place: 1, won: true }),
  row('2', '89.804', { place: 3 })
];

describe('결과가 나온 공고의 사업장 칸', () => {
  test('등록한 차례대로 넣은 값과 등수가 서고, 넣지 않은 사업장도 자리에 남는다', () => {
    const cells = resultCells(outcome, roster, businesses);
    expect(cells.map(({ name }) => name)).toEqual(businesses.map(({ name }) => name));
    expect(cells.map(({ main }) => (main.kind === 'value' ? main.text : main.kind))).toEqual([
      '89.670',
      '89.804',
      '89.500',
      '89.779',
      'none'
    ]);
    expect(cells.map(({ note }) => note?.text ?? null)).toEqual([
      '낙찰',
      '3등',
      '하한미달',
      '안 넣음',
      null
    ]);
    expect(cells[0]?.note?.tone).toBe('won');
    expect(cells.every(({ copy, suggested }) => copy === null && suggested === null)).toBe(true);
  });

  test('넣지 않은 사업장은 마감 전에 받은 추천과 금액이 서고, 받은 추천이 없으면 안 넣음만 남는다', () => {
    const [received] = resultCells(outcome, roster, businesses).slice(3);
    expect(received?.note).toEqual({ text: '안 넣음', tone: 'received' });
    expect(received?.amount).toBe('7,711,000원');
    const unseen = {
      ...outcome,
      rows: outcome.rows.map((row) => ({ ...row, shownValue: { state: 'none' } }))
    } as unknown as Opened;
    const [empty] = resultCells(unseen, roster, businesses).slice(3);
    expect(empty?.main.kind).toBe('none');
    expect(empty?.note).toEqual({ text: '안 넣음', tone: 'plain' });
  });

  test('하한 위와 하한미달을 사업장마다 한 번씩 세고, 하한을 모르면 세지 않는다', () => {
    expect(resultTally(roster, true)).toBe('하한 위 2곳, 하한미달 1곳');
    expect(resultTally(roster.slice(1), true)).toBe('하한 위 2곳');
    expect(resultTally(roster, false)).toBeNull();
    expect(resultTally([], true)).toBeNull();
  });
});

import { describe, expect, test } from 'bun:test';

import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import type { OwnBusiness } from './names';
import type { RosterRow } from './roster';
import { resultTextOf, standingOf } from './standing';

const businesses = ['1', '2', '3'].map((businessId) => ({
  businessId,
  name: `사업장 ${businessId}`,
  supplierPartyId: `9${businessId}`
})) as unknown as readonly OwnBusiness[];
const outcomeOf = (value: unknown) => value as MyAuctionOutcomeV1Response;
const opened = outcomeOf({
  state: 'opened',
  rows: [
    { businessId: '1', bid: {}, rank: { rank: 1 }, result: 'below-floor' },
    { businessId: '2', bid: {}, rank: { rank: 7 }, result: 'above-floor' },
    { businessId: '3', bid: {}, rank: { rank: 2 }, result: 'above-floor' }
  ]
});
const waiting = outcomeOf({
  state: 'roster-pending',
  beforeOpening: {
    rows: [
      { businessId: '1', bid: null },
      { businessId: '2', bid: {} }
    ]
  }
});

describe('기준 사업장', () => {
  test('주소가 고른 곳이 먼저이고, 모르는 번호면 등수가 가장 앞선 사업장이 선다', () => {
    expect(standingOf(businesses, ['1'], opened)?.businessId).toBe('1');
    expect(standingOf(businesses, ['404'], opened)?.businessId).toBe('3');
  });

  test('여러 곳을 골라 왔으면 그 안에서 등수가 앞선 곳이 서고, 고르지 않은 곳은 서지 않는다', () => {
    expect(standingOf(businesses, ['1', '2'], opened)?.businessId).toBe('2');
    expect(standingOf(businesses, ['404', '1'], opened)?.businessId).toBe('1');
    expect(standingOf(businesses, ['3', '1'], waiting)?.businessId).toBe('1');
  });

  test('명단이 나오기 전에는 넣은 사업장이 먼저 서고 그 곁에만 넣음이 붙는다', () => {
    expect(standingOf(businesses, [], waiting)?.businessId).toBe('2');
    expect(resultTextOf(waiting, '2', null)?.text).toBe('넣음');
    expect(resultTextOf(waiting, '1', null)).toBeNull();
  });

  test('원천이 하한미달 줄에 순위를 적었어도 등수로 말하지 않는다', () => {
    expect(resultTextOf(opened, '1', null)).toEqual({ text: '하한미달', placed: false });
  });

  test('결과를 모르는 사업장은 원천에 순위가 있어도 등수를 붙이지 않는다', () => {
    const blind = outcomeOf({
      state: 'opened',
      rows: [{ businessId: '1', bid: {}, rank: { rank: 5 }, result: 'unknown' }]
    });
    expect(resultTextOf(blind, '1', null)).toBeNull();
    expect(resultTextOf(blind, '1', [])).toBeNull();
  });

  test('명단을 읽었으면 원천의 순위가 아니라 칸과 같은 등수를 말한다', () => {
    const rows = [{ businessId: '2', place: 5 }] as unknown as readonly RosterRow[];
    expect(resultTextOf(opened, '2', null)?.text).toBe('7등');
    expect(resultTextOf(opened, '2', rows)?.text).toBe('5등');
  });

  test('한 사업장이 두 번 넣었으면 하한미달 줄이 아니라 낙찰한 줄의 등수를 말한다', () => {
    const rows = [
      { businessId: '2', place: null, low: true, won: false },
      { businessId: '2', place: 1, low: false, won: true }
    ] as unknown as readonly RosterRow[];
    expect(resultTextOf(opened, '2', rows)?.text).toBe('1등');
  });
});

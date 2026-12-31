import { describe, expect, test } from 'bun:test';

import { roundOf, valuesOf } from '@/app/(workspace)/auctions/[auctionId]/__fixtures__/values';

import { nameRows } from './round-names';

describe('고른 공고 명단의 eatbid 줄', () => {
  test('추천 한 줄이 그 값의 자리에 선다', () => {
    const rows = nameRows({
      round: roundOf('1', '2026-12-10T02:00:00Z'),
      rows: [],
      own: new Set(),
      standingBid: true,
      values: valuesOf([{ auctionId: '1', replay: '88.351' }]).of('1')
    });
    expect(rows.map(({ name, line, rate }) => [name, line, rate.text])).toEqual([
      ['추천', 'eatbid', '88.351']
    ]);
  });
});

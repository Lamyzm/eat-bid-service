import { describe, expect, test } from 'bun:test';

import { roundOf, valuesOf } from '@/app/(workspace)/auctions/[auctionId]/__fixtures__/values';

import { nameRows } from './round-names';

const models = { k2: '88.400', v6: '88.300', b0: '88.200' };
const rowsOf = (replay: string, same: 'k2' | null) =>
  nameRows({
    round: roundOf('1', '2026-12-10T02:00:00Z'),
    rows: [],
    own: new Set(),
    standingBid: true,
    values: valuesOf([{ auctionId: '1', month: '2026-12', replay, models }], {
      '2026-12': same
    }).of('1')
  }).map(({ name, method = null, line, rate }) => [name, method, line, rate.text]);

describe('고른 공고 명단의 eatbid 줄', () => {
  test('그 달의 추천과 같은 방식은 추천 줄이 함께 말한다', () => {
    expect(rowsOf('88.400', 'k2')).toEqual([
      ['eatbid B0', null, 'model-b0', '88.200'],
      ['eatbid V6', null, 'model-v6', '88.300'],
      ['eatbid 추천', 'k2', 'eatbid', '88.400']
    ]);
  });

  test('나눈 값이면 추천과 방식 셋이 저마다의 값에 선다', () => {
    expect(rowsOf('88.351', null)).toEqual([
      ['eatbid B0', null, 'model-b0', '88.200'],
      ['eatbid V6', null, 'model-v6', '88.300'],
      ['eatbid 추천', null, 'eatbid', '88.351'],
      ['eatbid K2', null, 'model-k2', '88.400']
    ]);
  });
});

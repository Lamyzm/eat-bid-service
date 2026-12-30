import { describe, expect, test } from 'bun:test';

import {
  roundOf,
  STANDING,
  valuesOf
} from '@/app/(workspace)/auctions/[auctionId]/__fixtures__/values';
import { faceSeries } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-series';

import { pastSheet } from './past-sheet';

const ROUNDS = [
  roundOf('1', '2026-09-10T02:00:00Z', { 91: '88.900' }),
  roundOf('2', '2026-12-10T02:00:00Z', { 91: '88.700' })
];
const sheetOf = (values: ReturnType<typeof valuesOf>) =>
  pastSheet(ROUNDS, faceSeries(ROUNDS, STANDING, values), values).rows.map(({ name, cells }) => [
    name,
    ...cells
  ]);
const notices = (september: string, december: string) => [
  { auctionId: '1', month: '2026-09', replay: september },
  { auctionId: '2', month: '2026-12', replay: december }
];

describe('보고서의 지난 낙찰 표', () => {
  test('추천이 모두 한 방식과 같으면 줄 이름에 방식을 붙이고 줄을 더하지 않는다', () => {
    const rows = sheetOf(
      valuesOf(notices('88.400', '88.410'), { '2026-09': 'k2', '2026-12': 'k2' }, 'k2')
    );
    expect(rows.map(([name]) => name)).toEqual(['가나푸드', '실제 낙찰', 'eatbid 추천 K2', '하한']);
    expect(rows[2]).toEqual(['eatbid 추천 K2', '88.400', '88.410']);
  });

  test('달마다 다르면 추천 줄 아래에 공고마다의 방식을 적는다', () => {
    const rows = sheetOf(
      valuesOf(notices('88.300', '88.410'), { '2026-09': 'v6', '2026-12': 'k2' })
    );
    expect(rows.slice(2, 4)).toEqual([
      ['eatbid 추천', '88.300', '88.410'],
      ['추천 방식', 'V6', 'K2']
    ]);
  });

  test('나눈 값은 추천 줄에 그대로 싣고 방식 줄을 두지 않는다', () => {
    const rows = sheetOf(
      valuesOf(notices('88.451', '88.452'), { '2026-09': null, '2026-12': null })
    );
    expect(rows.map(([name]) => name)).toEqual(['가나푸드', '실제 낙찰', 'eatbid 추천', '하한']);
    expect(rows[2]).toEqual(['eatbid 추천', '88.451', '88.452']);
  });
});

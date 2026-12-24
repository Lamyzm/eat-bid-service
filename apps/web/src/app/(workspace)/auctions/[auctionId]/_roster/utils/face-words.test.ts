import { describe, expect, test } from 'bun:test';

import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { RosterRow } from '@/app/(workspace)/auctions/[auctionId]/_utils/roster';

import { faceWords } from './face-words';

const rowOf = (party: string, rate: string, rest: Partial<RosterRow>): RosterRow => ({
  key: party,
  party,
  name: party,
  rate: rateOf(rate),
  amount: null,
  place: null,
  low: false,
  won: false,
  businessId: party === '우리' ? '1' : null,
  ...rest
});
const wordsOf = (...rows: readonly RosterRow[]) =>
  faceWords({ rows, standingId: '1', floor: rateOf('88.0'), national: null, absent: false });

describe('접힌 명단 칸의 글', () => {
  test('1등이 철회해 낙찰 업체보다 낮게 넣었으면 낮았다고 말한다', () => {
    const words = wordsOf(
      rowOf('우리', '88.2', { place: 1 }),
      rowOf('나래', '88.4', { place: 2, won: true })
    );
    expect(words.number).toEqual({ kind: 'place', place: 1 });
    expect(words.lines[0]).toBe('나래보다 0.200%p 낮았어요');
  });

  test('낙찰한 사업장은 스스로가 아니라 바로 위 업체와 견준다', () => {
    const lines = (...rows: readonly RosterRow[]) => wordsOf(...rows).lines;
    const first = rowOf('나래', '88.2', { place: 1 });
    const mine = rowOf('우리', '88.4', { place: 2, won: true });
    expect(lines(first, mine, rowOf('다온', '88.5', { place: 3 }))[1]).toBe(
      '3등 다온보다 0.100%p 낮았어요'
    );
    expect(lines(first, mine)).toEqual(['낙찰 88.400%']);
  });

  test('하한을 몰라 등수가 없는 것을 하한미달이라 하지 않는다', () => {
    expect(wordsOf(rowOf('우리', '88.2', {})).number).toEqual({ kind: 'word', text: '등수 모름' });
    expect(wordsOf(rowOf('우리', '87.9', { low: true })).number).toEqual({
      kind: 'word',
      text: '하한미달'
    });
  });

  test('낙찰 업체와의 금액 차이는 명단의 두 금액을 원 단위까지 뺀 값이다', () => {
    const won = rowOf('나래', '88.4', { place: 1, won: true, amount: '7602420' });
    const mine = rowOf('우리', '88.6', { place: 2, amount: '7604135' });
    expect(wordsOf(won, mine).lines[1]).toBe('금액으로 1,715원 차이');
    expect(wordsOf(won, { ...mine, amount: '7602420' }).lines).toHaveLength(1);
  });
});

import { describe, expect, test } from 'bun:test';

import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import { firstView, toCompare, toggleAdded, toggleCompared, type AddedFirm } from './past-view';

const rounds = ['1', '2', '3', '4', '5', '6'].map((auctionId) => ({ auctionId })) as Round[];

const add = (list: readonly AddedFirm[], party: string) =>
  toggleAdded(list, party, `업체 ${party}`);
const toneOf = (list: readonly AddedFirm[], party: string) =>
  list.find((firm) => firm.party === party)?.tone;

describe('지난 낙찰에서 고른 것', () => {
  test('보던 공고를 비교에 데려가고 최근 3건은 남긴다', () => {
    expect(toCompare(firstView([]), rounds, '1').compared).toEqual(['4', '5', '6', '1']);
    expect(toCompare(firstView([]), rounds, '5').compared).toEqual(['4', '5', '6']);
  });

  test('다섯 건이 차면 가장 앞의 공고가 빠지고 보던 공고가 들어온다', () => {
    const full = { ...firstView([]), compared: ['1', '2', '3', '4', '5'] };
    expect(toCompare(full, rounds, '6').compared).toEqual(['2', '3', '4', '5', '6']);
  });

  test('비교할 공고는 하나보다 줄지 않고 다섯보다 늘지 않는다', () => {
    expect(toggleCompared(['1'], '1')).toEqual(['1']);
    expect(toggleCompared(['1', '2', '3', '4', '5'], '6')).toEqual(['1', '2', '3', '4', '5']);
    expect(toggleCompared(['1', '2'], '1')).toEqual(['2']);
  });

  test('업체를 빼거나 넘치게 더해도 남은 업체의 색은 그대로다', () => {
    const three = add(add(add([], 'a'), 'b'), 'c');
    expect(add(three, 'a').map(({ party, tone }) => [party, tone])).toEqual([
      ['b', 1],
      ['c', 2]
    ]);
    const four = add(three, 'd');
    expect(four.map(({ party }) => party)).toEqual(['b', 'c', 'd']);
    expect(toneOf(four, 'b')).toBe(1);
    expect(toneOf(four, 'd')).toBe(0);
  });
});

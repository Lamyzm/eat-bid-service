import { describe, expect, test } from 'bun:test';

import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import {
  firstView,
  roundsAround,
  shownIndexOf,
  shownRounds,
  toCompare,
  toggleAdded,
  toggleCompared,
  type AddedFirm
} from './past-view';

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

  test('날짜순은 고른 품목의 공고를, 비교는 전체 품목에서 고른 공고를 세운다', () => {
    const awarded = Array.from({ length: 14 }, (_, index) => ({
      auctionId: String(index)
    })) as Round[];
    const idsOf = (view: Parameters<typeof shownRounds>[0]) =>
      shownRounds(view, ['2', '6'], awarded, rounds).map(({ auctionId }) => auctionId);
    expect(idsOf({ mode: 'time', recent: true })).toEqual(
      awarded.slice(2).map(({ auctionId }) => auctionId)
    );
    expect(idsOf({ mode: 'time', recent: false })).toHaveLength(14);
    expect(idsOf({ mode: 'compare', recent: true })).toEqual(['2', '6']);
  });

  test('비교할 공고는 하나보다 줄지 않고 다섯보다 늘지 않는다', () => {
    expect(toggleCompared(['1'], '1')).toEqual(['1']);
    expect(toggleCompared(['1', '2', '3', '4', '5'], '6')).toEqual(['1', '2', '3', '4', '5']);
    expect(toggleCompared(['1', '2'], '1')).toEqual(['2']);
  });

  test('가리킨 공고, 고른 공고, 가장 최근 공고의 차례로 볼 자리를 정한다', () => {
    expect(shownIndexOf(rounds, '2', '4')).toBe(1);
    expect(shownIndexOf(rounds, null, '4')).toBe(3);
    expect(shownIndexOf(rounds, '없는 공고', null)).toBe(5);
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

describe('접힌 그림에 세울 공고', () => {
  const idsOf = (openId: string, room: number) =>
    roundsAround(rounds, openId, room).map(({ auctionId }) => auctionId);

  test('지난 공고를 열면 앞뒤가 함께 보인다', () => {
    expect(idsOf('3', 3)).toEqual(['2', '3', '4']);
    expect(idsOf('3', 4)).toEqual(['1', '2', '3', '4']);
  });

  test('끝의 공고면 모자란 쪽을 반대쪽으로 채운다', () => {
    expect(idsOf('1', 3)).toEqual(['1', '2', '3']);
    expect(idsOf('6', 3)).toEqual(['4', '5', '6']);
  });

  test('지난 공고가 아니면 최근 공고를, 자리가 넉넉하면 모두 세운다', () => {
    expect(idsOf('9', 3)).toEqual(['4', '5', '6']);
    expect(idsOf('1', 10)).toHaveLength(6);
  });
});

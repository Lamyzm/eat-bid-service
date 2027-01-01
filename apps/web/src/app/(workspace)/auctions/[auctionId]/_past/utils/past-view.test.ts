import { describe, expect, test } from 'bun:test';

import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import {
  comparedOf,
  faceRounds,
  firstView,
  isBanded,
  roundsAround,
  seesWhole,
  shownIndexOf,
  shownRounds,
  toCompare,
  toggleAdded,
  toggleCompared,
  type AddedFirm
} from './past-view';

/** 번호가 곧 개찰한 날이다. */
const openedOn = (day: number, auctionId = String(day)) =>
  ({ auctionId, openedAt: `2026-03-${String(day).padStart(2, '0')}T02:00:00Z` }) as Round;
const rounds = [1, 2, 3, 4, 5, 6].map((day) => openedOn(day));
/** 그날 개찰한 공고를 열었다. */
const at = (day: number) => openedOn(day).openedAt;
const SOON = at(9);

const add = (list: readonly AddedFirm[], party: string) =>
  toggleAdded(list, party, `업체 ${party}`);
const toneOf = (list: readonly AddedFirm[], party: string) =>
  list.find((firm) => firm.party === party)?.tone;

describe('지난 낙찰에서 고른 것', () => {
  test('보던 공고를 비교에 데려가고 최근 3건은 남긴다', () => {
    expect(toCompare(firstView([]), rounds, { openedAt: SOON, active: '1' }).compared).toEqual([
      '4',
      '5',
      '6',
      '1'
    ]);
    expect(toCompare(firstView([]), rounds, { openedAt: null, active: '5' }).compared).toEqual([
      '4',
      '5',
      '6'
    ]);
  });

  test('처음 비교할 공고는 지난 공고를 열었으면 그 공고와 앞뒤다', () => {
    expect(comparedOf(firstView([]), rounds, at(3))).toEqual(['2', '3', '4']);
    expect(comparedOf(firstView([]), rounds, SOON)).toEqual(['4', '5', '6']);
  });

  test('다섯 건이 차면 가장 앞의 공고가 빠지고 보던 공고가 들어온다', () => {
    const full = { ...firstView([]), compared: ['1', '2', '3', '4', '5'] };
    expect(toCompare(full, rounds, { openedAt: SOON, active: '6' }).compared).toEqual([
      '2',
      '3',
      '4',
      '5',
      '6'
    ]);
  });

  test('날짜순은 고른 품목의 공고를, 비교는 전체 품목에서 고른 공고를 세운다', () => {
    const awarded = Array.from({ length: 14 }, (_, index) => openedOn(index + 1, String(index)));
    const idsOf = (view: Parameters<typeof shownRounds>[0], openedAt = at(20)) =>
      shownRounds(view, { compared: ['2', '6'], awarded, everyAwarded: rounds, openedAt }).map(
        ({ auctionId }) => auctionId
      );
    expect(idsOf({ mode: 'time', reach: 'few' })).toEqual(
      awarded.slice(2).map(({ auctionId }) => auctionId)
    );
    expect(idsOf({ mode: 'time', reach: 'few' }, at(4))).toEqual(
      awarded.slice(0, 12).map(({ auctionId }) => auctionId)
    );
    expect(idsOf({ mode: 'time', reach: 'window' })).toHaveLength(14);
    expect(idsOf({ mode: 'compare', reach: 'whole' })).toEqual(['2', '6']);
  });

  test('전체 기간은 날짜순에서만 본다. 공고는 다른 조회가 실으므로 2년치를 세우지 않는다', () => {
    expect(seesWhole({ mode: 'time', reach: 'whole' })).toBe(true);
    expect(seesWhole({ mode: 'compare', reach: 'whole' })).toBe(false);
    expect(seesWhole({ mode: 'time', reach: 'window' })).toBe(false);
    const both = { compared: [], awarded: rounds, everyAwarded: rounds, openedAt: SOON };
    expect(shownRounds({ mode: 'time', reach: 'whole' }, both)).toEqual([]);
  });

  test('읽어 둔 2년보다 오래된 공고를 보다가 비교로 가면 처음 3건을 세운다', () => {
    const next = toCompare(firstView([]), rounds, { openedAt: SOON, active: '아주 오래된 공고' });
    expect(next.mode).toBe('compare');
    expect(next.compared).toEqual(['4', '5', '6']);
  });

  test('비교할 공고는 하나보다 줄지 않고 다섯보다 늘지 않는다', () => {
    expect(toggleCompared(['1'], '1')).toEqual(['1']);
    expect(toggleCompared(['1', '2', '3', '4', '5'], '6')).toEqual(['1', '2', '3', '4', '5']);
    expect(toggleCompared(['1', '2'], '1')).toEqual(['2']);
  });

  test('가리킨 공고, 고른 공고, 개찰이 가장 가까운 공고의 차례로 볼 자리를 정한다', () => {
    expect(shownIndexOf(rounds, ['2', '4'], SOON)).toBe(1);
    expect(shownIndexOf(rounds, [null, '4'], SOON)).toBe(3);
    expect(shownIndexOf(rounds, ['없는 공고', null], SOON)).toBe(5);
    expect(shownIndexOf(rounds, ['없는 공고'], null)).toBe(5);
    expect(shownIndexOf(rounds, ['없는 공고'], at(3))).toBe(2);
    expect(shownIndexOf([], [], SOON)).toBe(-1);
  });

  test('연 공고가 지난 목록에 없으면 이웃한 공고에 흰 띠를 깔지 않는다', () => {
    const [round] = rounds;
    expect(isBanded(round, '1')).toBe(true);
    expect(isBanded(round, '유찰됐거나 막 명단이 나온 공고')).toBe(false);
    expect(isBanded(undefined, '1')).toBe(false);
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
  const idsOf = (day: number, room: number) =>
    roundsAround(rounds, at(day), room).map(({ auctionId }) => auctionId);

  test('지난 공고를 열면 앞뒤가 함께 보인다', () => {
    expect(idsOf(3, 3)).toEqual(['2', '3', '4']);
    expect(idsOf(3, 4)).toEqual(['2', '3', '4', '5']);
  });

  test('앞뒤는 건수가 아니라 개찰이 가까운 차례로 고른다', () => {
    const uneven = [1, 2, 3, 10, 11, 12, 13].map((day) => openedOn(day));
    expect(roundsAround(uneven, at(10), 4).map(({ auctionId }) => auctionId)).toEqual([
      '10',
      '11',
      '12',
      '13'
    ]);
  });

  test('끝의 공고면 모자란 쪽을 반대쪽으로 채운다', () => {
    expect(idsOf(1, 3)).toEqual(['1', '2', '3']);
    expect(idsOf(6, 3)).toEqual(['4', '5', '6']);
  });

  test('아직 개찰하지 않았거나 개찰 시각을 모르면 최근 공고를, 자리가 넉넉하면 모두 세운다', () => {
    expect(idsOf(9, 3)).toEqual(['4', '5', '6']);
    expect(roundsAround(rounds, null, 3).map(({ auctionId }) => auctionId)).toEqual([
      '4',
      '5',
      '6'
    ]);
    expect(idsOf(1, 10)).toHaveLength(6);
  });

  test('이 공고가 유찰이어서 세울 공고에 없어도 개찰이 가까운 공고를 세운다', () => {
    const awarded = rounds.filter(({ auctionId }) => auctionId !== '3');
    expect(roundsAround(awarded, at(3), 2).map(({ auctionId }) => auctionId)).toEqual(['2', '4']);
  });

  test('값이 오지 않은 공고는 빼고, 하나도 오지 않았으면 낙찰값만으로 세운다', () => {
    const won = (auctionId: string, points: Round['points']) =>
      ({ auctionId, win: { party: null, name: '', rate: null }, points }) as unknown as Round;
    const failed = { auctionId: '8', win: null, points: [] } as unknown as Round;
    const facesOf = (found: readonly Round[]) =>
      faceRounds(found, null).map(({ auctionId }) => auctionId);
    expect(facesOf([won('7', null), failed, won('9', [])])).toEqual(['9']);
    expect(facesOf([won('7', null), failed, won('9', null)])).toEqual(['7', '9']);
  });
});

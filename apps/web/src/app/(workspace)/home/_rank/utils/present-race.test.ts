import type {
  MyWinnerRankingV1Response,
  WinnerRankingBusinessWire,
  WinnerRankingCumulativeWire
} from '@eatbid/contracts/api/v1/me';
import { describe, expect, test } from 'bun:test';

import type { HomeBusiness } from '@/app/(workspace)/home/_utils/home-businesses';
import { ownRanks, pickedFirm, raceBars, raceLines } from './present-race';

const top = (entries: readonly (readonly [id: string, rank: number, count: number])[]) =>
  entries.map(([supplierPartyId, rank, auctionCount]) => ({
    supplierPartyId,
    name: `(주)업체 ${supplierPartyId}`,
    businessId: supplierPartyId === '71' ? '1' : null,
    rank,
    auctionCount
  }));

const series = (id: string, counts: readonly number[], ranks: readonly (number | null)[]) => ({
  supplierPartyId: id,
  name: `(주)업체 ${id}`,
  counts,
  ranks
});

const cumulative = {
  months: [
    {
      month: '2026-10',
      top: top([
        ['81', 1, 3],
        ['82', 2, 2]
      ])
    },
    {
      month: '2026-11',
      top: top([
        ['81', 1, 8],
        ['71', 2, 4]
      ])
    }
  ],
  series: [
    series('81', [3, 8], [1, 1]),
    series('82', [2, 2], [2, 4]),
    series('71', [0, 4], [null, 2]),
    series('72', [1, 3], [3, 3])
  ]
} as unknown as WinnerRankingCumulativeWire;

const business = (businessId: string, supplierPartyId: string | null): HomeBusiness => ({
  businessId,
  name: `사업장 ${businessId}`,
  shortName: `사업장 ${businessId}`,
  supplierPartyId
});
const rank = (businessId: string) =>
  ({ businessId, rank: null, auctionCount: 0 }) as unknown as WinnerRankingBusinessWire;

describe('순위 펼침', () => {
  test('막대는 고른 달까지의 순위와 건수이고 내 사업장을 표시한다', () => {
    expect(
      raceBars(cumulative, 1).map(({ name, count, share, mine }) => [name, count, share, mine])
    ).toEqual([
      ['업체 81', 8, 1, false],
      ['업체 71', 4, 0.5, true]
    ]);
    expect(raceBars(cumulative, 0).map((bar) => bar.rank)).toEqual([1, 2]);
  });

  test('선은 마지막 달 상위와 내 사업장만 그리고 고른 업체를 맨 위에 그린다', () => {
    const lines = raceLines(cumulative, 1, '81', new Set(['71', '72']));
    expect(lines.map((line) => [line.supplierPartyId, line.role])).toEqual([
      ['71', 'mine'],
      ['72', 'mine'],
      ['81', 'picked']
    ]);
    // 지난달 상위에만 있던 업체도 고르면 선이 생긴다.
    expect(raceLines(cumulative, 0, '82', new Set()).map((line) => line.supplierPartyId)).toEqual([
      '81',
      '71',
      '82'
    ]);
  });

  test('달을 앞으로 옮겨도 눈금은 마지막 달 1위에 맞춘다', () => {
    const line = raceLines(cumulative, 0, '81', new Set()).at(-1);
    expect(line?.heights).toEqual([3 / 8]);
    expect(line?.count).toBe(3);
  });

  test('내 사업장이 네 곳까지면 순위 차례로 모두 보이고 순위가 없으면 0건으로 뒤에 선다', () => {
    const own = ownRanks(
      cumulative,
      0,
      [rank('1'), rank('2'), rank('3')],
      [business('1', '71'), business('2', '72'), business('3', null)]
    );
    expect(own.rest).toEqual([]);
    expect(own.first.map((entry) => [entry.name, entry.rank, entry.count])).toEqual([
      ['사업장 2', 3, 1],
      ['사업장 1', null, 0],
      ['사업장 3', null, 0]
    ]);
  });

  test('사업장 목록을 못 읽었으면 0건이라고 하지 않고 순위를 뺀다', () => {
    expect(ownRanks(cumulative, 1, [rank('1'), rank('2')], [])).toEqual({ first: [], rest: [] });
  });

  test('다섯 곳부터는 막대에 없는 사업장을 앞 순위 셋까지 보이고 나머지를 뒤로 미룬다', () => {
    const own = ownRanks(cumulative, 1, ['1', '2', '3', '4', '5', '6'].map(rank), [
      business('1', '71'),
      business('2', '72'),
      business('3', null),
      business('4', null),
      business('5', '82'),
      business('6', null)
    ]);
    expect(own.first.map((entry) => [entry.businessId, entry.rank])).toEqual([
      ['2', 3],
      ['5', 4],
      ['3', null]
    ]);
    expect(own.rest.map((entry) => entry.businessId)).toEqual(['4', '6']);
  });

  test('고른 업체가 사업장을 바꾼 뒤의 순위에 없으면 1위를 고른 것으로 본다', () => {
    const response = { top: top([['81', 1, 8]]) } as unknown as MyWinnerRankingV1Response;
    expect(pickedFirm({ response, cumulative }, null)).toBe('81');
    expect(pickedFirm({ response, cumulative }, '72')).toBe('72');
    expect(pickedFirm({ response, cumulative }, '99')).toBe('81');
    const nobody = { ...response, top: [] };
    expect(pickedFirm({ response: nobody, cumulative }, '99')).toBeNull();
  });
});

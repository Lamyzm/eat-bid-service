import type { MyWinnerRankingV1Response } from '@eatbid/contracts/api/v1/me';
import { describe, expect, test } from 'bun:test';

import { firstCaption, rankView } from './present-ranking';

const firm = (rank: number, auctionCount: number, businessId: string | null = null) => ({
  supplierPartyId: String(7000 + rank),
  name: `주식회사 업체 ${rank}`,
  businessId,
  rank,
  auctionCount
});

const ranking = (input: Partial<MyWinnerRankingV1Response>) =>
  ({ businesses: [], top: [], ...input }) as unknown as MyWinnerRankingV1Response;

const nameOf = (businessId: string) => `사업장 ${businessId}`;
/** 사업장 3은 eaT 명단에서 아직 찾지 못했다. */
const firmOf = (businessId: string) => (businessId === '3' ? null : `90${businessId}`);

describe('낙찰 1위 업체 칸', () => {
  test('1위 아래로 일곱 줄을 보이고 순위 밖의 내 사업장 가운데 가장 앞선 곳을 끝에 세운다', () => {
    const view = rankView(
      ranking({
        top: Array.from({ length: 12 }, (_, index) => firm(index + 1, 24 - index)),
        businesses: [
          { businessId: '1', rank: 40, auctionCount: 3 },
          { businessId: '2', rank: 24, auctionCount: 12 },
          { businessId: '3', rank: null, auctionCount: 0 }
        ] as unknown as MyWinnerRankingV1Response['businesses']
      }),
      nameOf,
      firmOf
    );
    if (view.kind !== 'ranked') throw new Error('순위 칸이 아니다');
    expect(view.first).toEqual({ name: '업체 1', count: 24, mine: false, tied: false });
    expect(view.rows.map((row) => row.rank)).toEqual([2, 3, 4, 5, 6, 7, 8, 24]);
    expect(view.rows.at(-1)).toMatchObject({
      name: '사업장 2',
      firmId: '902',
      count: 12,
      share: 0.5,
      mine: true,
      pinned: true
    });
  });

  test('누르면 고를 업체를 줄마다 갖고, 명단에서 찾지 못한 내 사업장만 비운다', () => {
    const view = rankView(
      ranking({
        top: Array.from({ length: 9 }, (_, index) => firm(index + 1, 24 - index)),
        businesses: [
          { businessId: '3', rank: 40, auctionCount: 3 }
        ] as unknown as MyWinnerRankingV1Response['businesses']
      }),
      nameOf,
      firmOf
    );
    if (view.kind !== 'ranked') throw new Error('순위 칸이 아니다');
    expect(view.rows[0]?.firmId).toBe('7002');
    expect(view.rows.at(-1)).toMatchObject({ rank: 40, firmId: null });
  });

  test('내 사업장이 일곱 줄 안에 있으면 제 순위에 서고 자리가 좁아도 남는 줄이 된다', () => {
    const view = rankView(
      ranking({
        top: [firm(1, 9), firm(2, 8), firm(3, 7), firm(4, 6, '5'), firm(5, 5, '6'), firm(6, 4)],
        businesses: [
          { businessId: '6', rank: 5, auctionCount: 5 },
          { businessId: '5', rank: 4, auctionCount: 6 }
        ] as unknown as MyWinnerRankingV1Response['businesses']
      }),
      nameOf,
      firmOf
    );
    if (view.kind !== 'ranked') throw new Error('순위 칸이 아니다');
    expect(view.rows.map((row) => row.rank)).toEqual([2, 3, 4, 5, 6]);
    expect(view.rows.filter((row) => row.pinned).map((row) => row.rank)).toEqual([4]);
  });

  test('1위가 내 사업장이면 끝에 다시 세우지 않는다', () => {
    const view = rankView(
      ranking({
        top: [firm(1, 5, '1'), firm(2, 4)],
        businesses: [
          { businessId: '1', rank: 1, auctionCount: 5 }
        ] as unknown as MyWinnerRankingV1Response['businesses']
      }),
      nameOf,
      firmOf
    );
    if (view.kind !== 'ranked') throw new Error('순위 칸이 아니다');
    expect(view.first.mine).toBe(true);
    expect(view.rows).toHaveLength(1);
  });

  test('건수가 같은 업체가 또 있으면 공동 1위라고 말한다', () => {
    const view = rankView(
      ranking({
        top: [firm(1, 5, '1'), firm(1, 5), firm(3, 4)],
        businesses: [
          { businessId: '1', rank: 1, auctionCount: 5 }
        ] as unknown as MyWinnerRankingV1Response['businesses']
      }),
      nameOf,
      firmOf
    );
    if (view.kind !== 'ranked') throw new Error('순위 칸이 아니다');
    expect(firstCaption(view.first)).toBe('내 사업장, 공동 1위, 최근 1년 내가 넣은 공고에서 5건');
    expect(firstCaption({ ...view.first, mine: false, tied: false })).toBe(
      '최근 1년 내가 넣은 공고에서 5건'
    );
  });

  test('사업장이 없는 계정, 넣은 적이 없는 계정, 낙찰 업체가 아직 나오지 않은 계정에는 내 순위가 없다', () => {
    expect(rankView(ranking({}), nameOf, firmOf).kind).toBe('unranked');
    const businesses = [
      { businessId: '1', rank: null, auctionCount: 0 }
    ] as unknown as MyWinnerRankingV1Response['businesses'];
    expect(rankView(ranking({ businesses, entered: 0 }), nameOf, firmOf).kind).toBe('unranked');
    expect(rankView(ranking({ businesses, entered: 3 }), nameOf, firmOf).kind).toBe('unranked');
  });
});

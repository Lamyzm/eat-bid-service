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

describe('낙찰 1위 업체 칸', () => {
  test('1위 아래로 세 업체를 보이고, 더 아래에 있는 내 사업장은 끌어 올리지 않는다', () => {
    const view = rankView(
      ranking({
        top: Array.from({ length: 9 }, (_, at) => firm(at + 1, 24 - at, at === 6 ? '1' : null))
      })
    );
    if (view.kind !== 'ranked') throw new Error('순위 칸이 아니다');
    expect(view.first).toEqual({ name: '업체 1', count: 24, mine: false, tied: false });
    expect(view.rows.map(({ rank, firmId }) => [rank, firmId])).toEqual([
      [2, '7002'],
      [3, '7003'],
      [4, '7004']
    ]);
    expect(view.rows.some(({ mine }) => mine)).toBe(false);
  });

  test('세 업체 안의 내 사업장은 내 것으로 표시하고 길이는 1위에 견준다', () => {
    const view = rankView(ranking({ top: [firm(1, 8), firm(2, 6), firm(3, 4, '5')] }));
    if (view.kind !== 'ranked') throw new Error('순위 칸이 아니다');
    expect(view.rows.map(({ mine, share }) => [mine, share])).toEqual([
      [false, 0.75],
      [true, 0.5]
    ]);
  });

  test('건수가 같은 업체가 또 있으면 공동 1위라고 말한다', () => {
    const view = rankView(ranking({ top: [firm(1, 5, '1'), firm(1, 5), firm(3, 4)] }));
    if (view.kind !== 'ranked') throw new Error('순위 칸이 아니다');
    expect(firstCaption(view.first)).toBe('내 사업장, 공동 1위, 내가 넣은 공고에서 5건');
    expect(firstCaption({ ...view.first, mine: false, tied: false })).toBe(
      '내가 넣은 공고에서 5건'
    );
  });

  test('사업장이 없는 계정, 넣은 적이 없는 계정, 낙찰 업체가 아직 나오지 않은 계정에는 내 순위가 없다', () => {
    expect(rankView(ranking({})).kind).toBe('unranked');
    const businesses = [
      { businessId: '1', rank: null, auctionCount: 0 }
    ] as unknown as MyWinnerRankingV1Response['businesses'];
    expect(rankView(ranking({ businesses, entered: 0 })).kind).toBe('unranked');
    expect(rankView(ranking({ businesses, entered: 3 })).kind).toBe('unranked');
  });
});

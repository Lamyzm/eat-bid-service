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

const own = (businessId: string) => ({ name: `사업장 ${businessId}`, firmId: `90${businessId}` });

const ranked = (input: Partial<MyWinnerRankingV1Response>) => {
  const view = rankView(ranking(input), own);
  if (view.kind !== 'ranked') throw new Error('순위 칸이 아니다');
  return view;
};

const standing = (businessId: string, rank: number | null, auctionCount: number) => ({
  businessId,
  linked: true,
  rank,
  auctionCount
});

describe('낙찰 1위 업체 칸', () => {
  test('1위 아래로 네 업체를 보이고, 더 아래에 있는 내 사업장은 가장 높은 곳 하나를 맨 끝에 붙인다', () => {
    const view = ranked({
      top: Array.from({ length: 9 }, (_, at) => firm(at + 1, 24 - at, at === 6 ? '1' : null)),
      businesses: [standing('2', 25, 3), standing('1', 7, 18), standing('3', null, 0)]
    });
    expect(view.first).toEqual({ name: '업체 1', count: 24, mine: false, tied: false });
    expect(view.rows.map(({ rank, name, firmId, mine }) => [rank, name, firmId, mine])).toEqual([
      [2, '업체 2', '7002', false],
      [3, '업체 3', '7003', false],
      [4, '업체 4', '7004', false],
      [5, '업체 5', '7005', false],
      [7, '사업장 1', '901', true]
    ]);
    expect(view.rows.at(-1)).toMatchObject({ count: 18, share: 0.75, pinned: true });
  });

  test('네 업체 안의 내 사업장은 내 것으로 표시하고 다시 붙이지 않는다', () => {
    const view = ranked({
      top: [firm(1, 8), firm(2, 6), firm(3, 4, '5')],
      businesses: [standing('5', 3, 4)]
    });
    expect(view.rows.map(({ mine, pinned, share }) => [mine, pinned, share])).toEqual([
      [false, false, 0.75],
      [true, true, 0.5]
    ]);
  });

  test('1위가 내 사업장이면 다음으로 높은 내 사업장을 붙이고, 없으면 붙이지 않는다', () => {
    const top = [firm(1, 8, '1'), firm(2, 6)];
    expect(ranked({ top, businesses: [standing('1', 1, 8)] }).rows).toHaveLength(1);
    const second = ranked({ top, businesses: [standing('1', 1, 8), standing('2', 9, 2)] });
    expect(second.rows.at(-1)).toMatchObject({ rank: 9, name: '사업장 2', mine: true });
  });

  test('건수가 같은 업체가 또 있으면 공동 1위라고 말한다', () => {
    const { first } = ranked({ top: [firm(1, 5, '1'), firm(1, 5), firm(3, 4)] });
    expect(firstCaption(first)).toBe('내 사업장, 공동 1위, 최근 1년 내가 넣은 공고에서 5건 낙찰');
    expect(firstCaption({ ...first, mine: false, tied: false })).toBe(
      '최근 1년 내가 넣은 공고에서 5건 낙찰'
    );
  });

  test('사업장이 없는 계정, 넣은 적이 없는 계정, 낙찰 업체가 아직 나오지 않은 계정에는 내 순위가 없다', () => {
    expect(rankView(ranking({}), own).kind).toBe('unranked');
    const businesses = [standing('1', null, 0)];
    expect(rankView(ranking({ businesses, entered: 0 }), own).kind).toBe('unranked');
    expect(rankView(ranking({ businesses, entered: 3 }), own).kind).toBe('unranked');
  });
});

import { describe, expect, test } from 'bun:test';

import type { MyWinnerRankingV1Response } from '@eatbid/contracts/api/v1/me';

import { firstCaption, rankView } from './present-ranking';

const entry = (
  id: number,
  rank: number,
  auctionCount: number,
  businessId: string | null = null
) => ({
  rank,
  supplierPartyId: String(id),
  name: `업체${id}`,
  auctionCount,
  businessId
});

function ranking(
  top: MyWinnerRankingV1Response['top'],
  businesses: MyWinnerRankingV1Response['businesses'] = []
): MyWinnerRankingV1Response {
  return { top, businesses } as unknown as MyWinnerRankingV1Response;
}

const nameOf = (id: string) => `사업장${id}`;
/** 사업장 3은 eaT 명단에서 아직 찾지 못했다. */
const firmOf = (businessId: string) => (businessId === '3' ? null : `90${businessId}`);

describe('낙찰 업체 순위 칸', () => {
  test('낙찰 업체가 하나도 없으면 순위가 없다', () => {
    expect(rankView(ranking([]), nameOf, firmOf)).toEqual({ kind: 'unranked' });
  });

  test('큰 글자로 선 1위를 빼고 2위부터 세우고, 뒤에 있는 내 사업장을 맨 끝에 붙인다', () => {
    const view = rankView(
      ranking(
        Array.from({ length: 12 }, (_, index) => entry(index + 1, index + 1, 20 - index)),
        [{ businessId: '7', linked: true, rank: 14, auctionCount: 5 }]
      ),
      nameOf,
      firmOf
    );
    if (view.kind !== 'ranked') throw new Error('순위가 있어야 한다');
    expect(view.rows.map(({ rank }) => rank)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 14]);
    expect(view.rows.at(-1)).toMatchObject({
      name: '사업장7',
      firmId: '907',
      mine: true,
      pinned: true,
      share: 0.25
    });
  });

  test('누르면 고를 업체를 줄마다 갖고, 명단에서 찾지 못한 내 사업장만 비운다', () => {
    const view = rankView(
      ranking(
        Array.from({ length: 10 }, (_, index) => entry(index + 1, index + 1, 20 - index)),
        [{ businessId: '3', linked: true, rank: 14, auctionCount: 5 }]
      ),
      nameOf,
      firmOf
    );
    if (view.kind !== 'ranked') throw new Error('순위가 있어야 한다');
    expect(view.rows[0]?.firmId).toBe('2');
    expect(view.rows.at(-1)).toMatchObject({ rank: 14, firmId: null });
  });

  test('이미 보이는 내 사업장은 두 번 세우지 않는다', () => {
    const view = rankView(
      ranking(
        [entry(1, 1, 9), entry(2, 2, 6, '7')],
        [{ businessId: '7', linked: true, rank: 2, auctionCount: 6 }]
      ),
      nameOf,
      firmOf
    );
    if (view.kind !== 'ranked') throw new Error('순위가 있어야 한다');
    expect(view.rows.map(({ key, pinned }) => [key, pinned])).toEqual([['2', true]]);
  });

  test('건수가 같은 1위가 더 있으면 공동 1위라고 말한다', () => {
    const view = rankView(ranking([entry(1, 1, 9), entry(2, 1, 9)]), nameOf, firmOf);
    if (view.kind !== 'ranked') throw new Error('순위가 있어야 한다');
    expect(firstCaption(view.first)).toBe('공동 1위, 넣은 공고에서 9건');
  });
});

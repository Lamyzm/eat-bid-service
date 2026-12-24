/** @module 책임: 펼친 순위의 줄 — 위 열두 업체와 그 밖의 내 사업장 — 을 정한다. 원본 업체를 찾지 못한 사업장은 낙찰한 공고를 읽을 수 없어 뺀다. */
import type { MyWinnerRankingV1Response } from '@eatbid/contracts/api/v1/me';

import type { BoardBusiness } from '@/app/(workspace)/results/_utils/board-businesses';
import { firmNameOf } from '@/app/(workspace)/results/_utils/firm-name';

export interface FullRank {
  readonly supplierPartyId: string;
  readonly rank: number;
  readonly name: string;
  readonly count: number;
  /** 1위를 1로 본 길이다. */
  readonly share: number;
  readonly mine: boolean;
}

export function fullRanks(
  { top, businesses }: Pick<MyWinnerRankingV1Response, 'top' | 'businesses'>,
  known: readonly BoardBusiness[]
): readonly FullRank[] {
  const most = top[0]?.auctionCount ?? 1;
  const listed = new Set(top.map(({ supplierPartyId }) => supplierPartyId));
  const outside = businesses.flatMap(({ businessId, rank, auctionCount }) => {
    const business = known.find((entry) => entry.businessId === businessId);
    const supplierPartyId = business?.supplierPartyId ?? null;
    if (rank === null || business === undefined || supplierPartyId === null) return [];
    if (listed.has(supplierPartyId)) return [];
    listed.add(supplierPartyId);
    return [
      {
        supplierPartyId,
        rank,
        name: business.shortName,
        count: auctionCount,
        share: auctionCount / most,
        mine: true
      }
    ];
  });
  return [
    ...top.map((entry) => ({
      supplierPartyId: entry.supplierPartyId,
      rank: entry.rank,
      name: firmNameOf(entry.name),
      count: entry.auctionCount,
      share: entry.auctionCount / most,
      mine: entry.businessId !== null
    })),
    ...outside.toSorted((left, right) => left.rank - right.rank)
  ];
}

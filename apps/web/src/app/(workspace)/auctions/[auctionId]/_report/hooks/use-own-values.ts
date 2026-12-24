/** @module 책임: 보고서의 사업장 표에 실을 이 공고의 값을 내 사업장 모두에 대해 읽는다. 한 번에 물을 수 있는 수만큼 나눠 묻는다. */
'use client';

import { useQueries } from '@tanstack/react-query';

import { myAuctionQueries } from '@/api/account';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import {
  NO_VALUES,
  presentEatbidValues,
  type NoticeValues
} from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';

/** 한 번에 물을 수 있는 사업장 수다(계약의 상한). */
const MOST = 10;

export interface OwnValues {
  readonly of: (businessId: string) => NoticeValues;
  /** 하나라도 못 읽었다. 빈칸이 값이 없는 것으로 읽히지 않게 보고서가 밝힌다. */
  readonly failed: boolean;
}

/** `null`이면 아직 읽는 중이다. */
export function useOwnValues(businessIds: readonly string[]): OwnValues | null {
  const { scope, notice } = useAuctionScope();
  const groups = Array.from({ length: Math.ceil(businessIds.length / MOST) }, (_, index) =>
    businessIds.slice(index * MOST, (index + 1) * MOST)
  );
  const reads = useQueries({
    queries: groups.map((ids) =>
      myAuctionQueries.modelValues(scope, { businessIds: ids, auctionIds: [notice.auctionId] })
    )
  });
  if (reads.some(({ isPending }) => isPending)) return null;
  return {
    failed: reads.some(({ data }) => data === undefined),
    of: (businessId) => {
      const data = reads[Math.floor(businessIds.indexOf(businessId) / MOST)]?.data;
      return (
        data?.kind === 'values' ? presentEatbidValues(data.response, businessId) : NO_VALUES
      ).of(notice.auctionId);
    }
  };
}

/** @module 책임: 유찰된 공고를 다시 낸 공고의 개찰 날짜를 읽는다. 재공고를 찾지 못한 공고는 아무것도 읽지 않는다. */
'use client';

import { skipToken, useQuery } from '@tanstack/react-query';

import { auctionQueries } from '@/api/auctions';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { rebidOf, type Rebid } from '../utils/rebid';

export function useRebid(isFailed: boolean): Rebid | null {
  const { notice } = useAuctionScope();
  const auctionId = isFailed ? (notice.rebid?.auctionId ?? null) : null;
  const { data, isLoading } = useQuery({
    ...auctionQueries.detail(auctionId ?? notice.auctionId),
    ...(auctionId === null ? { queryFn: skipToken } : {})
  });
  return auctionId === null ? null : rebidOf(auctionId, data?.schedule.openedAt ?? null, isLoading);
}

/** @module 책임: 크롬 확장을 한 번도 연결하지 않은 계정인지 읽는다. 넣은 값이 보이는 계정은 이미 연결했으므로 묻지 않고, 모르면 연결하지 않았다고 말하지 않는다. */
'use client';

import { useQuery } from '@tanstack/react-query';

import { accountQueries } from '@/api/account';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';

export function useExtensionMissing(ask: boolean): boolean {
  const { scope } = useAuctionScope();
  const { data } = useQuery({ ...accountQueries.readiness(scope), enabled: ask });
  return (
    ask &&
    data !== undefined &&
    data.businesses.length > 0 &&
    data.businesses.every(({ firstEatObservedAt }) => firstEatObservedAt === null)
  );
}

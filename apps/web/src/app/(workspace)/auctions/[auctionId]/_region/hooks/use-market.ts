/** @module 책임: 이 공고와 지역, 품목, 하한율, 낙찰 방식이 같은 공고의 지난 1년 낙찰 분포를 칸이 고를 상태로 돌려준다. */
'use client';

import { useQuery } from '@tanstack/react-query';

import { analysisQueries } from '@/api/analysis';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import type { ReadState } from '@/app/(workspace)/auctions/[auctionId]/_utils/read-state';
import { presentMarket, type MarketShape } from '../utils/bars';

const NO_MARKET: MarketShape = { total: 0, median: null, below: null, barsOf: () => [] };

export function useMarket(): ReadState<MarketShape> {
  const { market } = useAuctionScope().reads;
  const query = useQuery({ ...analysisQueries.distribution(market), select: presentMarket });
  if (market === null) return { kind: 'ready', value: NO_MARKET, refreshing: false };
  if (query.data === undefined)
    return query.isError
      ? { kind: 'failed', retry: () => void query.refetch() }
      : { kind: 'pending' };
  return { kind: 'ready', value: query.data, refreshing: query.isPlaceholderData };
}

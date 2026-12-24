/** @module 책임: 이 공고와 지역, 품목, 하한율, 낙찰 방식이 같은 공고의 지난 1년 낙찰 분포를 칸이 고를 상태로 돌려준다. */
'use client';

import { useQuery } from '@tanstack/react-query';

import { analysisQueries } from '@/api/analysis';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { readOf, type ReadState } from '@/app/(workspace)/auctions/[auctionId]/_utils/read-state';
import { presentMarket, type MarketShape } from '../utils/bars';

/** 값이 null이면 지역이나 하한율을 모르는 공고라 견줄 조건이 없다. 낙찰이 0건인 것과 다르다. */
export function useMarket(): ReadState<MarketShape | null> {
  const { market } = useAuctionScope().reads;
  const query = useQuery({ ...analysisQueries.distribution(market), select: presentMarket });
  if (market === null) return { kind: 'ready', value: null, refreshing: false };
  return readOf(query);
}

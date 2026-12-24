/** @module 책임: 기준 사업장의 지역에 열린 공고를 넣을 공고 화면과 같은 읽기로 받는다. 고른 사람만 부르게 목록이 화면에 설 때 읽는다. */
'use client';

import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';

import { workBoardQueries } from '@/api/account';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import type { ReadState } from '@/app/(workspace)/auctions/[auctionId]/_utils/read-state';
import { presentNear, type NearBoard } from '../utils/near';

export function useNear(businessId: string): ReadState<NearBoard> {
  const { scope, notice } = useAuctionScope();
  const query = useQuery(
    workBoardQueries.board(scope, { businessIds: [businessId], eligibilityAreaIds: [], items: [] })
  );
  const { refetch } = query;
  const retry = useCallback(() => void refetch(), [refetch]);
  if (query.data === undefined)
    return query.isError ? { kind: 'failed', retry } : { kind: 'pending' };
  if (query.data.kind === 'forbidden') return { kind: 'failed', retry };
  return {
    kind: 'ready',
    value: presentNear(query.data.response, businessId, notice.auctionId),
    refreshing: query.isPlaceholderData
  };
}

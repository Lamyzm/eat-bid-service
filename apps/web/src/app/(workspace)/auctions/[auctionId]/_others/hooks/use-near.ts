/** @module 책임: 기준 사업장의 지역에 열린 공고를 넣을 공고 화면과 같은 읽기로 받는다. 고른 사람만 부르게 목록이 화면에 설 때 읽는다. */
'use client';

import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';

import { workBoardQueries } from '@/api/account';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { readOf, type ReadState } from '@/app/(workspace)/auctions/[auctionId]/_utils/read-state';
import { presentNear, type NearBoard } from '../utils/near';

export function useNear(businessId: string): ReadState<NearBoard> {
  const { scope, notice } = useAuctionScope();
  const query = useQuery(
    workBoardQueries.board(scope, { businessIds: [businessId], eligibilityAreaIds: [], items: [] })
  );
  const { refetch } = query;
  const retry = useCallback(() => void refetch(), [refetch]);
  const read = readOf(query);
  if (read.kind !== 'ready') return read;
  if (read.value.kind === 'forbidden') return { kind: 'failed', retry };
  return { ...read, value: presentNear(read.value.response, businessId, notice.auctionId) };
}

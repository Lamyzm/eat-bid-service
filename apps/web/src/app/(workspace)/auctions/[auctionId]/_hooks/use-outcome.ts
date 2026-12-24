/**
 * @module 책임: 이 공고의 내 결과를 칸이 고를 상태 하나로 돌려준다. 개찰 시각이 지나 명단을 기다리는 동안만 같은 조회를 되풀이해 명단이 들어온 순간을 안다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';
import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';
import { useRouter } from 'next/navigation';

import { myAuctionQueries } from '@/api/account';

import type { ReadState } from '../_utils/read-state';
import { useAuctionScope } from './use-auction-scope';
import { usePassed } from './use-now';

export function useOutcome(): ReadState<MyAuctionOutcomeV1Response> {
  const { scope, notice, asOf } = useAuctionScope();
  const passed = usePassed(asOf, notice.openedAt);
  const router = useRouter();
  const { data, isError, refetch } = useQuery(myAuctionQueries.outcome(scope, notice.auctionId));
  // 같은 열쇠의 읽기라 되풀이해 받은 답이 위 조회에도 그대로 들어온다.
  useQuery({
    ...myAuctionQueries.outcomeWatch(scope, notice.auctionId),
    enabled:
      data?.kind === 'outcome' &&
      (data.response.state === 'roster-pending' || (data.response.state === 'not-opened' && passed))
  });
  if (data === undefined)
    return isError ? { kind: 'failed', retry: () => void refetch() } : { kind: 'pending' };
  if (data.kind === 'not-found') return { kind: 'failed', retry: () => router.refresh() };
  return { kind: 'ready', value: data.response, refreshing: false };
}

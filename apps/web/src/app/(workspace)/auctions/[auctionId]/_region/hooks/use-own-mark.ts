/** @module 책임: 이 공고의 내 결과와 고른 사업장을 읽어 지역 분포에 얹을 값 하나를 돌려준다. */
'use client';

import { useMemo } from 'react';

import { useOutcome } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-outcome';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { ownMarkOf, type OwnMark } from '../utils/own-mark';

export function useOwnMark(): OwnMark | null {
  const outcome = useOutcome();
  const { businesses, standing } = useStanding();
  const standingId = standing?.businessId ?? null;
  const found = outcome.kind === 'ready' ? outcome.value : null;
  return useMemo(
    () => (found === null || standingId === null ? null : ownMarkOf(found, businesses, standingId)),
    [found, businesses, standingId]
  );
}

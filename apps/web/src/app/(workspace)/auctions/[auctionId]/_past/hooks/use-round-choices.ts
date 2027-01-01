/** @module 책임: 펼친 지난 낙찰에서 고를 수 있는 공고 — 고른 품목, 전체 품목, 비교에 넣은 공고 — 와 그 기간을 부르는 말을 낸다. */
'use client';

import { useMemo } from 'react';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { pastSpan, type PastSpan } from '../utils/past-span';
import { comparedOf, type PastView } from '../utils/past-view';

export interface RoundChoices {
  /** 고른 품목의 낙찰이 나온 공고다. */
  readonly awarded: readonly Round[];
  readonly everyAwarded: readonly Round[];
  readonly compared: readonly string[];
  readonly span: PastSpan;
}

export function useRoundChoices(
  chosen: PastView['compared'],
  timed: readonly Round[],
  all: readonly Round[]
): RoundChoices {
  const { notice, asOf } = useAuctionScope();
  const { openedAt } = notice;
  const awarded = useMemo(() => timed.filter(({ win }) => win !== null), [timed]);
  const everyAwarded = useMemo(() => all.filter(({ win }) => win !== null), [all]);
  return useMemo(
    () => ({
      awarded,
      everyAwarded,
      compared: comparedOf({ compared: chosen }, awarded, openedAt),
      span: pastSpan(awarded, openedAt, asOf)
    }),
    [awarded, everyAwarded, chosen, openedAt, asOf]
  );
}

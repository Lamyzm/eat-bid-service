/** @module 책임: 명단이 나오기 전 첫 칸이 쓰는 재료 — 단계와 시간, 사업장마다의 값, 예상 참여 업체 수 — 를 모은다. */
'use client';

import { useMemo } from 'react';

import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useNow } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-now';
import { useRounds } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-rounds';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { crowdGuess } from '../utils/crowd';
import { valuesAfter, valuesBefore } from '../utils/own-values';
import { presentFailed, presentProgress } from '../utils/progress';

export function useProgress(outcome: MyAuctionOutcomeV1Response) {
  const { notice } = useAuctionScope();
  const { businesses, standing, registered } = useStanding();
  const rounds = useRounds();
  const now = useNow(outcome.asOf);
  const values = useMemo(
    () =>
      outcome.state === 'opened'
        ? valuesAfter(outcome, businesses)
        : valuesBefore(outcome.beforeOpening, businesses),
    [outcome, businesses]
  );
  return {
    progress:
      outcome.state === 'opened'
        ? presentFailed({
            now,
            openedAt: outcome.openedAt,
            rebidId: notice.rebid?.auctionId ?? null
          })
        : presentProgress({
            now,
            deadlineAt: notice.deadlineAt,
            openedAt: notice.openedAt,
            rosterExpectedAt: outcome.rosterExpectedAt ?? null
          }),
    values,
    /** 사업장 목록을 못 읽은 것을 값이 없는 것과 나눈다. */
    registered,
    standing,
    rounds,
    /** 개찰한 뒤에는 참여 업체 수를 예상할 까닭이 없다. */
    crowd:
      outcome.state === 'not-opened' && rounds.kind === 'ready' ? crowdGuess(rounds.value) : null,
    bidderCount: outcome.state === 'opened' ? outcome.bidderCount : null
  };
}

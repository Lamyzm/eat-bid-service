/** @module 책임: 명단이 나오기 전 첫 칸이 쓰는 재료 — 단계와 시간, 사업장마다의 값과 칸, 예상 참여 업체 수, 재공고 — 를 모은다. */
'use client';

import { useMemo } from 'react';

import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useNow } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-now';
import { usePriorRounds } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-prior-rounds';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { useYearBasis } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-year-basis';
import { ownValuesIn } from '@/app/(workspace)/auctions/[auctionId]/_utils/own-values';
import { crowdGuess } from '../utils/crowd';
import { leadLines, presentFailed, presentProgress } from '../utils/progress';
import { stripValues } from '../utils/strip-values';
import { useRebid } from './use-rebid';

export function useProgress(outcome: MyAuctionOutcomeV1Response) {
  const { notice } = useAuctionScope();
  const { businesses, standing, registered, pick } = useStanding();
  const rounds = usePriorRounds();
  const now = useNow(outcome.asOf);
  const yearBasis = useYearBasis();
  const rebid = useRebid(outcome.state === 'opened');
  const progress =
    outcome.state === 'opened'
      ? presentFailed({
          now,
          openedAt: outcome.openedAt,
          yearBasis,
          hasRebid: notice.rebid !== null
        })
      : presentProgress({
          now,
          deadlineAt: notice.deadlineAt,
          openedAt: notice.openedAt,
          rosterExpectedAt: outcome.rosterExpectedAt ?? null
        });
  /** 개찰한 뒤에는 참여 업체 수를 예상할 까닭이 없다. */
  const crowd =
    outcome.state === 'not-opened' && rounds.kind === 'ready' ? crowdGuess(rounds.value) : null;
  const lines = leadLines({
    progress,
    crowd: crowd?.middle ?? null,
    bidderCount: outcome.state === 'opened' ? outcome.bidderCount : null,
    isMany: businesses.length > 1
  });
  const { biddable, failed } = progress;
  const standingId = standing?.businessId ?? null;
  const { floorRate } = notice;
  const strip = useMemo(
    () =>
      stripValues({
        values: ownValuesIn(outcome, businesses),
        businesses,
        standingId,
        biddable,
        isOver: failed,
        floorRate
      }),
    [outcome, businesses, standingId, biddable, failed, floorRate]
  );
  return {
    progress,
    strip,
    lines,
    /** 사업장 목록을 못 읽은 것을 값이 없는 것과 나눈다. */
    registered,
    standing,
    pick,
    rounds,
    rebid,
    crowd
  };
}

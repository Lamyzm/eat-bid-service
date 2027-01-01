/** @module 책임: 화면이 읽은 이 공고의 내용을 보고서 한 부로 모은다. 모두 받기 전에는 null이라 덜 찬 종이를 인쇄하지 않는다. */
'use client';

import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useEatbidValues } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-eatbid-values';
import { useOfferedValues } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-offered-values';
import { useNow } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-now';
import { useRoster } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-roster';
import { useRounds } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-rounds';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { useYearBasis } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-year-basis';
import { stageOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/stage';
import { useMarket } from '@/app/(workspace)/auctions/[auctionId]/_region/hooks/use-market';
import { useReference } from '@/app/(workspace)/auctions/[auctionId]/_region/hooks/use-reference';
import { ownSheet } from '../utils/own-rows';
import { useOwnValues } from './use-own-values';

const NOBODY: readonly string[] = [];

export function useReport(outcome: MyAuctionOutcomeV1Response) {
  const { notice } = useAuctionScope();
  const { businesses, standing, registered } = useStanding();
  const now = useNow(outcome.asOf);
  const yearBasis = useYearBasis();
  const rounds = useRounds();
  const values = useEatbidValues();
  const offered = useOfferedValues(values);
  const market = useMarket();
  const reference = useReference(notice.floorRate);
  const roster = useRoster();
  const stage = stageOf(outcome);
  const placed = stage === 'opened';
  const own = useOwnValues(placed ? businesses.map(({ businessId }) => businessId) : NOBODY);
  const waiting =
    own === null ||
    registered.kind === 'pending' ||
    rounds.kind === 'pending' ||
    values.kind === 'pending' ||
    market.kind === 'pending' ||
    (placed && roster.kind === 'pending');
  if (waiting) return null;
  return {
    notice,
    now,
    yearBasis,
    stage,
    standing,
    registered,
    own: ownSheet(outcome, businesses, own.of, roster.kind === 'ready' ? roster.value : null),
    rounds,
    values: offered,
    /** 표나 그림에서 eatbid 값이 빠졌다. */
    unread: own.failed || values.kind === 'failed',
    market,
    reference,
    roster: placed ? roster : null
  };
}

export type Report = NonNullable<ReturnType<typeof useReport>>;

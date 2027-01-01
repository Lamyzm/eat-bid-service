/** @module 책임: 이 학교 표에 세울 공고와, 등수를 다시 매기는 데 쓰는 공고마다의 명단을 읽는다. */
'use client';

import { useMemo } from 'react';

import { useEatbidValues } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-eatbid-values';
import { useRoundBook } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-round-book';
import { useRounds } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-rounds';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import {
  joinReads,
  mapRead,
  type ReadState
} from '@/app/(workspace)/auctions/[auctionId]/_utils/read-state';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { withPoints } from '@/app/(workspace)/auctions/[auctionId]/_utils/round-book';
import { schoolNotices, type SchoolNotices } from '../utils/school-notices';

export function useSchoolNotices(standing: OwnBusiness): ReadState<SchoolNotices> {
  return mapRead(joinReads(useRounds(), useEatbidValues()), ([rounds, values]) =>
    schoolNotices(rounds, values, standing)
  );
}

/** 회차 응답은 최근 공고에만 점을 싣는다. 등수를 다시 매기려면 넣은 공고마다의 명단이 모두 있어야 한다. */
export function useListedRounds(rounds: readonly Round[]): ReadState<readonly Round[]> {
  const { book, waiting, failed, retry } = useRoundBook(
    rounds.toReversed().map(({ auctionId }) => auctionId)
  );
  const listed = useMemo(() => rounds.map((round) => withPoints(round, book)), [rounds, book]);
  if (failed) return { kind: 'failed', retry };
  return waiting ? { kind: 'pending' } : { kind: 'ready', value: listed, refreshing: false };
}

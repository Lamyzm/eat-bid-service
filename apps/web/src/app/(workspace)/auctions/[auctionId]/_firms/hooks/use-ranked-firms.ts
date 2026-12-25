/** @module 책임: 펼친 업체 기록이 세울 줄과 열을 만든다 — 최근 공고의 명단을 읽어 업체마다 공고별 등수를 붙이고 고른 순서로 세운다. */
'use client';

import { useMemo } from 'react';

import { useRoundBook } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-round-book';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import type { SchoolBidders } from '@/app/(workspace)/auctions/[auctionId]/_utils/bidders';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { withPoints } from '@/app/(workspace)/auctions/[auctionId]/_utils/round-book';
import { DRAWN_NOTICES } from '../utils/firm-gaps';
import { RANKED_NOTICES, type FirmSort } from '../utils/firm-rows';
import { useFirmTable } from './use-firm-table';

export function useRankedFirms(
  { firms, notices }: SchoolBidders,
  rounds: readonly Round[],
  { sort, several }: { readonly sort: FirmSort; readonly several: boolean }
) {
  const { businesses } = useStanding();
  const recent = useMemo(() => rounds.slice(-DRAWN_NOTICES), [rounds]);
  const { book, waiting, failed, retry } = useRoundBook(
    recent.toReversed().map(({ auctionId }) => auctionId)
  );
  const listed = useMemo(() => recent.map((round) => withPoints(round, book)), [recent, book]);
  const ranked = useMemo(() => listed.slice(-RANKED_NOTICES), [listed]);
  const table = useFirmTable({ firms, businesses, ranked }, { sort, several });
  return { listed, table: { ...table, notices }, waiting, failed, retry };
}

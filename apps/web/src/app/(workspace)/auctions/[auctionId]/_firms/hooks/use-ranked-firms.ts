/** @module 책임: 펼친 업체 기록이 세울 줄과 열을 만든다 — 최근 공고의 명단을 읽어 업체마다 공고별 등수를 붙이고 고른 순서로 세운다. */
'use client';

import { useMemo } from 'react';

import { useRoundBook } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-round-book';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import type { SchoolBidders } from '@/app/(workspace)/auctions/[auctionId]/_utils/bidders';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { withPoints } from '@/app/(workspace)/auctions/[auctionId]/_utils/round-book';
import { DRAWN_NOTICES } from '../utils/firm-gaps';
import {
  firmColumns,
  firmRows,
  listedFirms,
  RANKED_NOTICES,
  type FirmSort
} from '../utils/firm-rows';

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
  // 순서를 바꿀 때 등수를 다시 붙이지 않는다. 줄이 그대로면 표의 줄도 다시 그리지 않는다.
  const every = useMemo(() => firmRows(firms, businesses, ranked), [firms, businesses, ranked]);
  const table = useMemo(
    () => ({ rows: listedFirms(every, sort), columns: firmColumns(ranked, several), notices }),
    [every, sort, ranked, several, notices]
  );
  return { listed, table, waiting, failed, retry };
}

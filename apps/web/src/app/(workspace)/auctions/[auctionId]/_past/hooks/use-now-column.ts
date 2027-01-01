/** @module 책임: 명단이 나오기 전의 이 공고를 `이번` 열로 돌려준다. 명단이 나왔거나, 아직 읽지 못했거나, 개찰일을 모르면 null이다. */
'use client';

import { useMemo } from 'react';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { usePassed } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-now';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { useValuesBefore } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-values-before';
import { monthDayText } from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';
import { nowColumn, type NowColumn } from '../utils/now-column';

export function useNowColumn(): NowColumn | null {
  const { notice, asOf } = useAuctionScope();
  const { businesses, standing } = useStanding();
  const standingId = standing?.businessId ?? null;
  const values = useValuesBefore();
  const { auctionId, openedAt } = notice;
  const opened = usePassed(asOf, openedAt);
  return useMemo(
    () =>
      values === null || openedAt === null
        ? null
        : nowColumn({
            auctionId,
            values,
            businesses,
            standingId,
            monthDay: monthDayText(openedAt),
            opened
          }),
    [auctionId, values, businesses, standingId, openedAt, opened]
  );
}

/** @module 책임: 업체 표의 줄과 열을 따로 기억해, 순서만 바꾸면 이미 그린 줄이 다시 그려지지 않게 한다. */
'use client';

import { useMemo } from 'react';

import type { SchoolBidder } from '@/app/(workspace)/auctions/[auctionId]/_utils/bidders';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { firmColumns, firmRows, listedFirms, type FirmSort } from '../utils/firm-rows';

export function useFirmTable(
  {
    firms,
    businesses,
    ranked
  }: {
    readonly firms: readonly SchoolBidder[];
    readonly businesses: readonly OwnBusiness[];
    readonly ranked: readonly Round[];
  },
  { sort, several }: { readonly sort: FirmSort; readonly several: boolean }
) {
  const every = useMemo(() => firmRows(firms, businesses, ranked), [firms, businesses, ranked]);
  const rows = useMemo(() => listedFirms(every, sort), [every, sort]);
  // 표의 줄마다 열을 받는다. 순서와 함께 묶으면 순서를 바꿀 때 열이 새로 생겨 모든 줄이 다시 그려진다.
  const columns = useMemo(() => firmColumns(ranked, several), [ranked, several]);
  return { rows, columns };
}

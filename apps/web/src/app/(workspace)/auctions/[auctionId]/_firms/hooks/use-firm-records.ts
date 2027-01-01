/**
 * @module 책임: 펼친 업체 기록이 읽는 셋 — 고른 품목의 업체 횟수, 그 품목의 공고, 품목마다의 건수 — 을 하나로 묶는다. 업체 횟수는 오늘까지 센 것이라 공고도 이
 * 공고 앞에서 끊지 않고 오늘까지 읽는다. 두 건수의 범위가 다르면 분모가 어긋난다.
 */
'use client';

import { useItemBidders } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-bidders';
import { useRoundsToNow } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-rounds-to-now';
import type { SchoolBidders } from '@/app/(workspace)/auctions/[auctionId]/_utils/bidders';
import type { ItemPick } from '@/app/(workspace)/auctions/[auctionId]/_utils/item-pick';
import {
  joinReads,
  type ReadState
} from '@/app/(workspace)/auctions/[auctionId]/_utils/read-state';
import {
  NO_ROUNDS,
  roundsIn,
  type Round
} from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { countsIn, NO_COUNTS, type ItemCounts } from '../utils/item-counts';

export function useFirmRecords(
  items: readonly ItemPick[]
): ReadState<readonly [SchoolBidders, readonly [readonly Round[], ItemCounts]]> {
  return joinReads(
    useItemBidders(items),
    joinReads(useRoundsToNow(items, NO_ROUNDS, roundsIn), useRoundsToNow([], NO_COUNTS, countsIn))
  );
}

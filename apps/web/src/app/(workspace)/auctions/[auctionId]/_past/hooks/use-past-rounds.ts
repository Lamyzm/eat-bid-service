/** @module 책임: 펼친 지난 낙찰 칸의 회차 두 벌 — 고른 품목의 회차와 이 학교의 전체 품목 회차 — 을 읽는다. 품목별 건수와 비교할 공고는 전체에서 고른다. */
'use client';

import { useItemRounds } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-item-rounds';
import type { ItemPick } from '@/app/(workspace)/auctions/[auctionId]/_utils/item-pick';
import {
  joinReads,
  type ReadState
} from '@/app/(workspace)/auctions/[auctionId]/_utils/read-state';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

const ALL_ITEMS: readonly ItemPick[] = [];

/** 앞이 고른 품목, 뒤가 전체 품목이다. */
export function usePastRounds(
  items: readonly ItemPick[]
): ReadState<readonly [readonly Round[], readonly Round[]]> {
  return joinReads(useItemRounds(items), useItemRounds(ALL_ITEMS));
}

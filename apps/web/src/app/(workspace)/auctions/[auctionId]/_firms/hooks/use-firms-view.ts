/** @module 책임: 펼친 업체 기록에서 고른 것 — 품목, 줄의 순서, 보는 업체 — 을 갖는다. */
'use client';

import { useState } from 'react';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import type { ItemPick } from '@/app/(workspace)/auctions/[auctionId]/_utils/item-pick';
import type { FirmSort } from '../utils/firm-rows';

export function useFirmsView() {
  const first = useAuctionScope().notice.items;
  const [items, showItems] = useState<readonly ItemPick[]>(first);
  const [sort, sortBy] = useState<FirmSort>('wins');
  const [party, showFirm] = useState<string | null>(null);
  return {
    items,
    sort,
    /** 아직 고르지 않았으면 null이고 낙찰이 가장 많은 업체를 본다. */
    party,
    changed: items.join(',') !== first.join(','),
    showItems,
    sortBy,
    showFirm,
    reset: () => showItems(first)
  };
}

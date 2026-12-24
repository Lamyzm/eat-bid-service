/** @module 책임: 품목을 여럿 고르는 판이다. 건수는 나머지 조건을 그대로 둔 채 그 품목만 골랐을 때의 낙찰 수다. */
'use client';

import { formatCount } from '@/shared/lib/number-format';

import { PickRow } from '@/app/(workspace)/auctions/[auctionId]/_components/pick-row';
import {
  ITEM_PICKS,
  itemPickName,
  toggleItem,
  type ItemPick
} from '@/app/(workspace)/auctions/[auctionId]/_utils/item-pick';
import { useItemCounts } from '../hooks/use-options';
import type { MarketQuery } from '../utils/condition';

function countText(count: number | null): string {
  return count === null ? '' : formatCount(count);
}

export function ItemPanel({
  items,
  query,
  onPick
}: {
  readonly items: readonly ItemPick[];
  readonly query: MarketQuery;
  readonly onPick: (items: readonly ItemPick[]) => void;
}) {
  const counts = useItemCounts(query);
  return (
    <div
      role='group'
      aria-label='품목'
      className='min-h-0 overflow-y-auto rounded-nav bg-panel p-1.5 [scrollbar-width:thin]'
    >
      <PickRow
        checked={items.length === 0}
        count={countText(counts.total)}
        onToggle={() => onPick([])}
      >
        전체 품목
      </PickRow>
      {ITEM_PICKS.map((item) => (
        <PickRow
          key={item}
          checked={items.includes(item)}
          count={countText(counts.of(item))}
          onToggle={() => onPick(toggleItem(items, item))}
        >
          {itemPickName(item)}
        </PickRow>
      ))}
    </div>
  );
}

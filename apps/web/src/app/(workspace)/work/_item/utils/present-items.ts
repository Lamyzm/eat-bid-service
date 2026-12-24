/** @module 책임: 품목마다의 건수를 많은 차례의 막대로 옮기고, 고른 품목의 이름을 정한다. */
import type { AuctionItemAtom, OpenAuctionFacets } from '@eatbid/contracts/api/v1/auctions';

import { itemsName, type ItemScope } from '@/app/(workspace)/work/_utils/items';

export interface ItemBar {
  readonly item: AuctionItemAtom;
  readonly count: number;
  readonly ratio: number;
  readonly picked: boolean;
}

export function itemBars(
  { items }: Pick<OpenAuctionFacets, 'items'>,
  picked: readonly AuctionItemAtom[]
): readonly ItemBar[] {
  const most = Math.max(1, ...items.map(({ count }) => count));
  return items
    .toSorted((left, right) => right.count - left.count)
    .map(({ item, count }) => ({
      item,
      count,
      ratio: count / most,
      picked: picked.includes(item)
    }));
}

/** 접힌 칸에는 몇 줄만 선다. 고른 품목이 줄 밖으로 밀리지 않게 앞에 세운다. */
export const pickedFirst = (bars: readonly ItemBar[]): readonly ItemBar[] => [
  ...bars.filter(({ picked }) => picked),
  ...bars.filter(({ picked }) => !picked)
];

export const itemFaceName = (picked: readonly AuctionItemAtom[]): string =>
  itemsName(picked) ?? '전체';

/** 품목이 적히지 않은 공고다. 품목으로 거르는 동안에만 더할지 고를 수 있다 — 거르지 않으면 이미 목록에 있다. */
export function unknownBar(
  { items, itemUnobserved }: Pick<OpenAuctionFacets, 'items' | 'itemUnobserved'>,
  { picked, unknown }: ItemScope
): {
  readonly count: number;
  readonly ratio: number;
  readonly picked: boolean;
  readonly canPick: boolean;
} {
  const most = Math.max(1, ...items.map(({ count }) => count));
  const filtering = picked.length > 0;
  return {
    count: itemUnobserved,
    // 가장 긴 막대를 넘지 않는다. 품목 미표시가 가장 많아도 품목끼리 견주는 자는 그대로다.
    ratio: Math.min(1, itemUnobserved / most),
    picked: unknown,
    canPick: filtering && (itemUnobserved > 0 || unknown)
  };
}

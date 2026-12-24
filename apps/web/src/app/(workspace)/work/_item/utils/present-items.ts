/** @module 책임: 품목마다의 건수를 많은 차례의 막대로 옮기고, 고른 품목의 이름을 정한다. */
import type { AuctionItemAtom, OpenAuctionFacets } from '@eatbid/contracts/api/v1/auctions';

import type { NoticeSearch } from '@/app/(workspace)/work/_utils/notice-search';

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

export function itemFaceName(picked: readonly AuctionItemAtom[]): string {
  const [first] = picked;
  if (first === undefined) return '전체';
  return picked.length === 1 ? first : `${first} 외\u00a0${picked.length - 1}개`;
}

/** 품목이 적히지 않은 공고다. 품목으로 거르는 동안에만 더할지 고를 수 있다 — 거르지 않으면 이미 목록에 있다. */
export function unknownBar(
  { items, itemUnobserved }: Pick<OpenAuctionFacets, 'items' | 'itemUnobserved'>,
  { item, itemUnknown }: Pick<NoticeSearch, 'item' | 'itemUnknown'>
): {
  readonly count: number;
  readonly ratio: number;
  readonly picked: boolean;
  readonly canPick: boolean;
} {
  const most = Math.max(1, ...items.map(({ count }) => count));
  const filtering = item.length > 0;
  return {
    count: itemUnobserved,
    // 가장 긴 막대를 넘지 않는다. 품목 미표시가 가장 많아도 품목끼리 견주는 자는 그대로다.
    ratio: Math.min(1, itemUnobserved / most),
    picked: filtering && itemUnknown,
    canPick: filtering && (itemUnobserved > 0 || itemUnknown)
  };
}

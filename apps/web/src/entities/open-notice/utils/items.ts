/** @module 책임: 품목 거름을 정한다. 고른 적이 없으면 최근 1년 동안 넣은 품목으로 거르고, 그때는 품목이 적히지 않은 공고도 함께 보인다(PDR-0042). */
import { AUCTION_ITEM_ATOMS, type AuctionItemAtom } from '@eatbid/contracts/api/v1/auctions';
import type { MyBidHistorySummaryV1Response } from '@eatbid/contracts/api/v1/me';

import type { NoticeSearch } from './notice-search';

export interface ItemScope {
  /** 거르는 품목이다. 모든 품목이면 비어 있다. */
  readonly picked: readonly AuctionItemAtom[];
  /** 품목이 적히지 않은 공고도 함께 본다. */
  readonly unknown: boolean;
}

export function resolveItems(
  { item, itemUnknown }: Pick<NoticeSearch, 'item' | 'itemUnknown'>,
  recent: readonly AuctionItemAtom[]
): ItemScope {
  const picked = item ?? recent;
  // 사용자가 고르지 않은 거름이 공고를 말없이 빼지 않게, 처음 거름에서는 켜 둔다.
  return { picked, unknown: picked.length > 0 && (itemUnknown ?? item === null) };
}

/** `육류 외 1개`. 고른 것이 없으면 null이다. */
export function itemsName([first, ...rest]: readonly AuctionItemAtom[]): string | null {
  if (first === undefined) return null;
  return rest.length === 0 ? first : `${first} 외\u00a0${rest.length}개`;
}

/** 최근 1년 동안 넣은 품목이다. 모든 품목을 넣었으면 거를 것이 없다. */
export function recentItems({ total }: MyBidHistorySummaryV1Response): readonly AuctionItemAtom[] {
  return total.items.length === AUCTION_ITEM_ATOMS.length
    ? []
    : total.items.map(({ item }) => item);
}

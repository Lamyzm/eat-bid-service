/**
 * @module 책임: 공고 상세에서 품목을 여럿 고르는 규칙 — 비면 전체, 품목을 못 읽은 공고도 한 갈래 — 과 고른 것의 이름, 조회 조건으로 바꾸는 셈을 갖는다. 지난 낙찰과
 * 지역 낙찰률이 같은 말로 같은 공고를 고른다.
 */
import { AUCTION_ITEM_ATOMS, type AuctionItemAtom } from '@eatbid/contracts/api/v1/auctions';

export type ItemPick = AuctionItemAtom | 'unknown';

export const ITEM_PICKS: readonly ItemPick[] = [...AUCTION_ITEM_ATOMS, 'unknown'];

export function itemPickName(item: ItemPick): string {
  return item === 'unknown' ? '품목 모름' : item;
}

export function itemPicksText(items: readonly ItemPick[]): string {
  const [first, ...rest] = items;
  if (first === undefined) return '전체 품목';
  return rest.length === 0 ? itemPickName(first) : `${itemPickName(first)} 외 ${rest.length}개`;
}

export function toggleItem(items: readonly ItemPick[], item: ItemPick): readonly ItemPick[] {
  return items.includes(item) ? items.filter((each) => each !== item) : [...items, item];
}

export function hasItem(
  round: { readonly items: readonly string[] },
  picks: readonly ItemPick[]
): boolean {
  if (picks.length === 0) return true;
  return round.items.length === 0
    ? picks.includes('unknown')
    : round.items.some((item) => picks.some((pick) => pick === item));
}

export interface ItemsQuery {
  readonly items?: AuctionItemAtom[];
  readonly itemUnknown?: 'include' | 'only';
}

/** 회차 조회와 분석 조회가 품목을 같은 꼴로 받는다. */
export function itemsQuery(items: readonly ItemPick[]): ItemsQuery {
  const atoms = items.flatMap((item) => (item === 'unknown' ? [] : [item]));
  if (items.length === 0) return {};
  if (atoms.length === 0) return { itemUnknown: 'only' };
  return items.includes('unknown') ? { items: atoms, itemUnknown: 'include' } : { items: atoms };
}

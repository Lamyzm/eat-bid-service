/** @module 책임: 회차 응답의 품목별 건수를 품목 창이 묻는 꼴로 바꾼다. 응답에 실린 공고를 세면 200건에서 끊기므로 서버가 센 수를 쓴다. */
import type { OrganizationRoundsRead } from '@/api/organizations';

import type { ItemPick } from '@/app/(workspace)/auctions/[auctionId]/_utils/item-pick';

/** 품목마다의 공고 수다. null은 전체 품목이다. */
export type ItemCounts = ReadonlyMap<ItemPick | null, number>;

export const NO_COUNTS: ItemCounts = new Map();

export function itemCounts({
  facets,
  meta
}: Extract<OrganizationRoundsRead, { kind: 'rounds' }>['response']): ItemCounts {
  return new Map<ItemPick | null, number>([
    [null, meta.sampleCount],
    ...facets.items.map(({ item, count }) => [item, count] as const),
    ['unknown', facets.itemUnobserved]
  ]);
}

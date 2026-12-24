/** @module 책임: 지역과 품목을 고르고 뺀 결과를 주소에 적을 값으로 옮긴다. 거름이 없어진 칸의 `모르는 공고도 함께`를 같이 끈다 — 켜진 채 숨으면 다음에 고를 때 몰래 걸린다. */
import type { AuctionItemAtom } from '@eatbid/contracts/api/v1/auctions';

import { resolveAreas, type AreaBasis, type AreaChoice } from './areas';
import type { ItemScope } from './items';
import type { NoticeSearch } from './notice-search';

export function areaChange(
  { chosen, without }: AreaChoice,
  basis: AreaBasis
): Partial<NoticeSearch> {
  const nationwide = resolveAreas({ chosen, without }, basis).kind === 'nationwide';
  return { area: chosen, without, ...(nationwide ? { areaUnknown: false } : {}) };
}

export const EVERY_ITEM: Partial<NoticeSearch> = { item: [], itemUnknown: null };

/** 품목 하나를 켜거나 끈다. 품목 미표시를 함께 보고 있었으면 그대로 함께 본다. 처음 거름에서 품목을 더했는데 공고가 줄지 않게 한다. */
export function toggleItem({ picked, unknown }: ItemScope, item: AuctionItemAtom) {
  const next = picked.includes(item) ? picked.filter((other) => other !== item) : [...picked, item];
  return next.length === 0 ? EVERY_ITEM : { item: next, itemUnknown: unknown };
}

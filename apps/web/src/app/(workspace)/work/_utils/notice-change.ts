/** @module 책임: 지역과 품목을 고르고 뺀 결과를 주소에 적을 값으로 옮긴다. 거름이 없어진 칸의 `모르는 공고도 함께`를 같이 끈다 — 켜진 채 숨으면 다음에 고를 때 몰래 걸린다. */
import type { AuctionItemAtom } from '@eatbid/contracts/api/v1/auctions';

import { resolveAreas, type AreaBasis, type AreaChoice } from './areas';
import type { NoticeSearch } from './notice-search';

export function areaChange(
  { chosen, without }: AreaChoice,
  basis: AreaBasis
): Partial<NoticeSearch> {
  const nationwide = resolveAreas({ chosen, without }, basis).kind === 'nationwide';
  return { area: chosen, without, ...(nationwide ? { areaUnknown: false } : {}) };
}

export function itemChange(item: readonly AuctionItemAtom[]): Partial<NoticeSearch> {
  return { item, ...(item.length === 0 ? { itemUnknown: false } : {}) };
}

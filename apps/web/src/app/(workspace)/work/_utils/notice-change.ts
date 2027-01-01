/** @module 책임: 지역과 품목을 고르고 뺀 결과를 주소에 적을 값으로 옮긴다. 거름이 없어진 칸의 `모르는 공고도 함께`를 같이 끈다 — 켜진 채 숨으면 다음에 고를 때 몰래 걸린다. */
import type { AuctionItemAtom } from '@eatbid/contracts/api/v1/auctions';

import {
  resolveAreas,
  toggleArea,
  type Area,
  type AreaBasis,
  type AreaChoice
} from '@/entities/open-notice/utils/areas';
import type { ItemScope } from '@/entities/open-notice/utils/items';
import type { NoticeSearch } from '@/entities/open-notice/utils/notice-search';
import type { NoticeFilterRead } from '@/entities/open-notice/utils/notice-summary';

export function areaChange(
  { chosen, without }: AreaChoice,
  basis: AreaBasis
): Partial<NoticeSearch> {
  const nationwide = resolveAreas({ chosen, without }, basis).kind === 'nationwide';
  return { area: chosen, without, ...(nationwide ? { areaUnknown: false } : {}) };
}

/** 지역 하나를 켜거나 끈다. */
export function areaToggle(
  { filter: { search }, areas, basis }: Pick<NoticeFilterRead, 'filter' | 'areas' | 'basis'>,
  area: Area
): Partial<NoticeSearch> {
  const choice = { chosen: search.area, without: search.without };
  return areaChange(toggleArea(choice, areas, area, basis), basis);
}

export const EVERY_ITEM: Partial<NoticeSearch> = { item: [], itemUnknown: null };

/** 품목 하나를 켜거나 끈다. 이때부터는 직접 고른 품목이라 그 품목의 공고만 나온다. `품목 미표시`는 사용자가 따로 켠 때만 함께 본다. */
export function toggleItem({ picked }: ItemScope, item: AuctionItemAtom): Partial<NoticeSearch> {
  const next = picked.includes(item) ? picked.filter((other) => other !== item) : [...picked, item];
  return next.length === 0 ? EVERY_ITEM : { item: next };
}

/** `품목 미표시`를 함께 볼지 바꾼다. 처음 상태로 돌아왔으면 주소에 남기지 않는다. */
export function toggleItemUnknown(
  { unknown }: ItemScope,
  { item }: Pick<NoticeSearch, 'item'>
): Partial<NoticeSearch> {
  const next = !unknown;
  return { itemUnknown: next === (item === null) ? null : next };
}

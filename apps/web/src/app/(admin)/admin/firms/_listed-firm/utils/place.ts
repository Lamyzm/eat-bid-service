/**
 * @module 책임: 업체가 주로 넣는 지역과 품목의 열쇠와 이름을 정한다. 전화할 곳, 업체 찾기, 업체 한 곳이 같은 업체를 같은 이름의 곳으로 부르게 한다(#1689).
 */
import { AUCTION_ITEM_ATOMS, type AuctionItemAtom } from '@eatbid/contracts/api/v1/auctions';

import type { OperatorFirmListV1Response, OperatorListedFirm } from '@/api/operator';
import { seatAreaText } from '@/app/(admin)/admin/_utils/seat-names';

/** 품목 여덟 밖의 두 자리다. `several`은 여러 품목을 함께 사는 공고, `unknown`은 품목을 알 수 없는 업체다. */
export type PlaceItem = AuctionItemAtom | 'several' | 'unknown';
export const PLACE_ITEMS: readonly PlaceItem[] = [...AUCTION_ITEM_ATOMS, 'several', 'unknown'];

/** 지역을 모르는 업체는 `0`으로 적는다. 지역의 번호는 1부터다. */
export function placeKey(areaCodeValueId: string | null, item: PlaceItem): string {
  return `${areaCodeValueId ?? '0'}.${item}`;
}

export interface FirmPlace {
  readonly key: string;
  readonly areaCodeValueId: string | null;
  readonly item: PlaceItem;
  /** `대전 김치류`처럼 지역과 품목을 이은 이름이다. */
  readonly name: string;
}

/** 시·군·구를 적지 않은 공고에만 넣은 업체다. */
const NO_AREA = '시·군 미표시';
const ITEM_NAME: Partial<Record<PlaceItem, string>> = {
  several: '여러 품목',
  unknown: '품목 미표시'
};

function itemName(item: PlaceItem): string {
  return ITEM_NAME[item] ?? item;
}

/** 이 목록들에는 도 `전체`가 오지 않아, 대전 같은 시의 `전체`를 떼어도 다른 곳과 겹치지 않는다. */
export function areaNames(areas: OperatorFirmListV1Response['areas']): ReadonlyMap<string, string> {
  return new Map(
    areas.map((area) => [area.codeValueId, seatAreaText(area).replace(/ 전체$/u, '')])
  );
}

/** 품목이 둘이면 두 곳이다. 비지 않는다. `area`와 `items`는 업체 하나를 말할 때의 지역과 품목이고, `text`는 둘을 이은 글이다: `대전 김치류·곡류`. */
export function firmPlaces(
  firm: OperatorListedFirm,
  names: ReadonlyMap<string, string>
): {
  readonly places: readonly FirmPlace[];
  readonly area: string;
  readonly items: string;
  readonly text: string;
} {
  const area = firm.mainAreaCodeValueId;
  const areaName = (area === null ? undefined : names.get(area)) ?? NO_AREA;
  const items: readonly PlaceItem[] =
    firm.items.kind === 'known' ? firm.items.items : [firm.items.kind];
  const itemText = items.map(itemName).join('·');
  return {
    places: items.map((item) => ({
      key: placeKey(area, item),
      areaCodeValueId: area,
      item,
      name: `${areaName} ${itemName(item)}`
    })),
    area: areaName,
    items: itemText,
    text: `${areaName} ${itemText}`
  };
}

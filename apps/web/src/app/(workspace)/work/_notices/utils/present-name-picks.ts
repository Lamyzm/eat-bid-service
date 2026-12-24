/** @module 책임: 찾기 칸에 적은 글이 지역이나 품목의 이름이면, 글자로 찾는 대신 그 거름으로 바꿀 줄을 정한다. `부산`을 적은 사람이 최근 넣은 지역 안에서만 찾다가 빈 목록을 보지 않게 한다. */
import type { AuctionItemAtom } from '@eatbid/contracts/api/v1/auctions';

import { areaFullName, type Area } from '@/app/(workspace)/work/_utils/areas';
import type { NoticeSearch } from '@/app/(workspace)/work/_utils/notice-search';

export interface NamePick {
  readonly key: string;
  readonly name: string;
  readonly patch: Partial<NoticeSearch>;
}

const SHOWN = 5;
const compact = (text: string) => text.replaceAll(/\s+/g, '');

/** 시군구 이름, 시도 이름, `경남 김해` 꼴의 앞머리가 맞으면 그 지역이다. 가운데 글자만 맞는 이름은 학교 이름일 때가 많아 뺀다. */
function areaMatches(area: Area, text: string): boolean {
  return [area.sigungu ?? '', compact(areaFullName(area))].some((name) => name.startsWith(text));
}

export function namePicks(
  written: string,
  areas: readonly Area[],
  items: readonly AuctionItemAtom[]
): readonly NamePick[] {
  const text = compact(written);
  if (text === '') return [];
  return [
    ...areas
      .filter((area) => areaMatches(area, text))
      // `경남`을 적었으면 경남 전체가 먼저다.
      .toSorted(
        (left, right) =>
          Number(left.sigungu !== null) - Number(right.sigungu !== null) ||
          areaFullName(left).localeCompare(areaFullName(right), 'ko')
      )
      .map((area) => ({
        key: `area-${area.id}`,
        name: areaFullName(area),
        patch: { area: [area.id], without: [], q: '' }
      })),
    ...items
      .filter((item) => item.startsWith(text))
      .map((item) => ({ key: `item-${item}`, name: item, patch: { item: [item], q: '' } }))
  ].slice(0, SHOWN);
}

/** @module 책임: 찾기 칸에 적은 글이 지역이나 품목의 이름이면, 글자로 찾는 대신 그 거름으로 바꿀 줄을 정한다. `부산`을 적은 사람이 최근 넣은 지역 안에서만 찾다가 빈 목록을 보지 않게 한다. */
import type { AuctionItemAtom } from '@eatbid/contracts/api/v1/auctions';

import { areaFullName, type Area } from '@/app/(workspace)/work/_utils/areas';
import type { NoticeSearch } from '@/app/(workspace)/work/_utils/notice-search';

export interface NamePick {
  readonly key: string;
  readonly name: string;
  /** 적은 글이 이 이름 그대로다. */
  readonly exact: boolean;
  readonly patch: Partial<NoticeSearch>;
}

const SHOWN = 5;
const compact = (text: string) => text.replaceAll(/\s+/g, '');

/** 시군구 이름, 시도 이름, `경남 김해` 꼴의 앞머리가 맞으면 그 지역이다. 가운데 글자만 맞는 이름은 학교 이름일 때가 많아 뺀다. */
function areaMatches(area: Area, text: string): boolean {
  return [area.sigungu ?? '', compact(areaFullName(area))].some((name) => name.startsWith(text));
}

/** 적은 글이 지역 이름 그대로인지 본다. `경남`은 경남 전체다. */
function isExact({ sido, sigungu, ...area }: Area, text: string): boolean {
  const names = sigungu === null ? [sido] : [sigungu];
  return [...names, areaFullName({ ...area, sido, sigungu })].some(
    (name) => compact(name) === text
  );
}

/**
 * Enter로 걸 거름이다. 이름이 그대로 맞는 것이 하나이거나 후보가 하나일 때만 정한다. `동구`처럼 여러 시도에 있는 이름은 첫 줄을 대신 고르지 않는다 — 다른 시도의
 * 공고가 나온다.
 */
export function enterPick(picks: readonly NamePick[]): NamePick | null {
  const exact = picks.filter((pick) => pick.exact);
  const [only, ...rest] = exact.length > 0 ? exact : picks;
  return only !== undefined && rest.length === 0 ? only : null;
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
      // 이름이 그대로 맞는 지역이 먼저이고, `경남`을 적었으면 경남 전체가 먼저다.
      .toSorted(
        (left, right) =>
          Number(isExact(right, text)) - Number(isExact(left, text)) ||
          Number(left.sigungu !== null) - Number(right.sigungu !== null) ||
          areaFullName(left).localeCompare(areaFullName(right), 'ko')
      )
      .map((area) => ({
        key: `area-${area.id}`,
        name: areaFullName(area),
        exact: isExact(area, text),
        patch: { area: [area.id], without: [], q: '' }
      })),
    ...items
      .filter((item) => item.startsWith(text))
      .map((item) => ({
        key: `item-${item}`,
        name: item,
        exact: item === text,
        patch: { item: [item], q: '' }
      }))
  ].slice(0, SHOWN);
}

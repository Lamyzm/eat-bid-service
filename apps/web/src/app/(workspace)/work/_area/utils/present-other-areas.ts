/** @module 책임: 고른 지역에 공고가 없을 때, 같은 조건의 공고가 있는 다른 지역과 그 건수를 많은 차례로 정한다. */
import { areaFullName, areaOf } from '@/entities/open-notice/utils/areas';
import { itemsName } from '@/entities/open-notice/utils/items';
import type { NoticeSummary } from '@/entities/open-notice/utils/notice-summary';

import { buttonsOf, type AreaButton } from './present-area-full';

/** 이보다 적은 곳은 `참가 제한 지역` 칸에서 찾는다. */
const MOST = 20;

export interface OtherAreas {
  readonly title: string;
  /** 건수는 그 지역을 눌렀을 때 목록에 설 수다. 어느 지역에도 없으면 비어 있다. */
  readonly places: readonly AreaButton[];
}

function titleOf({ filter: { search, items } }: NoticeSummary): string {
  const { day, q, fresh, rebid, floor } = search;
  if (day !== null || q.trim() !== '' || fresh || rebid || floor !== null)
    return '같은 조건의 공고가 있는 지역';
  const item = itemsName(items.picked);
  return `${item === null ? '' : `${item} `}공고가 있는 지역`;
}

export function otherAreas(summary: NoticeSummary): OtherAreas {
  return {
    title: titleOf(summary),
    places: buttonsOf(
      summary,
      summary.facets.eligibilityAreas.map(({ area }) => areaOf(area)),
      areaFullName
    )
      .filter(({ on, count }) => !on && count > 0)
      .toSorted((left, right) => right.count - left.count)
      .slice(0, MOST)
  };
}

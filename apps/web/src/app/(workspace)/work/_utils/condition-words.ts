/** @module 책임: 걸어 둔 거름이 지역과 품목뿐인지 가리고, 그 둘을 한 이름(`경남 의령군 육류`)으로 부른다. 공고가 없을 때의 문장이 쓴다. */
import { areaFullName, hasUnnamed, type Area } from '@/entities/open-notice/utils/areas';
import type { NoticeSearch } from '@/entities/open-notice/utils/notice-search';
import type { NoticeFilterRead } from '@/entities/open-notice/utils/notice-summary';

/** 이름을 다 적는 품목 수다. 더 많으면 첫 품목과 수로 줄인다. */
const ITEMS_SHOWN = 2;

/** 날, 이름, `조건` 판의 거름은 지역과 품목의 이름만으로 부를 수 없다. */
export const isAreaAndItemOnly = ({ day, q, fresh, rebid, floor }: NoticeSearch): boolean =>
  day === null && q.trim() === '' && !fresh && !rebid && floor === null;

function areaWords([first, ...rest]: readonly Area[]): string | null {
  if (first === undefined) return null;
  return rest.length === 0
    ? areaFullName(first)
    : `${areaFullName(first)} 등 ${rest.length + 1}곳의`;
}

function itemWords(items: readonly string[]): string | null {
  const [first] = items;
  if (first === undefined) return null;
  return items.length <= ITEMS_SHOWN ? items.join(', ') : `${first} 등 ${items.length}개 품목`;
}

/** 부를 것이 없거나 이름을 모르는 지역이 있으면 null이다. */
export function scopeName({
  filter: { search, items },
  areas
}: Pick<NoticeFilterRead, 'filter' | 'areas'>): string | null {
  if (!isAreaAndItemOnly(search) || hasUnnamed(areas)) return null;
  const words = [areaWords(areas.picked), itemWords(items.picked)].filter((word) => word !== null);
  return words.length === 0 ? null : words.join(' ');
}

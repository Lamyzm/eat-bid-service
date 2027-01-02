/** @module 책임: 지역 하나를 골랐을 때 남는 공고 수를 정한다. 접힌 칸과 펼친 칸의 타일이 함께 써서 같은 지역에 다른 수를 적지 않는다. */
import type { NoticeSummary } from '@/entities/open-notice/utils/notice-summary';
import { areaOf, type Area } from '@/entities/open-notice/utils/areas';

export const litIds = ({ areas }: Pick<NoticeSummary, 'areas'>): ReadonlySet<string> =>
  new Set([...areas.picked, ...areas.added].map(({ id }) => id));

/** 사용자가 뺀 시도 전체다. 시군구를 골라도 다시 켜지지 않는다. 최근 넣은 지역이라 다시 켜졌으면 뺀 것이 아니다. */
export const isRemoved = (
  summary: Pick<NoticeSummary, 'areas' | 'filter'>,
  wholeId: string
): boolean => summary.filter.search.without.includes(wholeId) && !litIds(summary).has(wholeId);

/** 시군구에는 함께 켜지는 시도 전체 제한 공고도 들어 있다. */
export function areaCounts(
  summary: Pick<NoticeSummary, 'areas' | 'facets' | 'filter'>
): (area: Pick<Area, 'id' | 'sidoCode'>) => number {
  const { eligibilityAreas } = summary.facets;
  const counts = new Map(eligibilityAreas.map((cell) => [cell.area.codeValueId, cell]));
  const wholes = new Map(
    eligibilityAreas
      .map(({ area, count }) => ({ ...areaOf(area), count }))
      .filter(({ sigungu }) => sigungu === null)
      .map((whole) => [whole.sidoCode, whole])
  );
  return ({ id, sidoCode }) => {
    const cell = counts.get(id);
    const whole = wholes.get(sidoCode);
    if (whole !== undefined && isRemoved(summary, whole.id)) return cell?.count ?? 0;
    // 이 지역만 적힌 공고가 없으면 칸이 오지 않는다. 골랐을 때 남는 것은 시도 전체 제한 공고다.
    return cell === undefined ? (whole?.count ?? 0) : (cell.countWithSido ?? cell.count);
  };
}

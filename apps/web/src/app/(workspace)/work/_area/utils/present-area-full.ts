/** @module 책임: 펼친 `참가 제한 지역`의 시도와 시군구 단추를 정한다. 시도 전체가 맨 앞이고 그다음은 공고가 많은 차례다. */
import type { NoticeSummary } from '@/entities/open-notice/utils/notice-summary';
import { areaFullName, areaOf, type Area } from '@/entities/open-notice/utils/areas';
import { sidoHeats } from './present-area-face';

export interface SidoView {
  /** 참가제한지역 코드의 앞 두 자리다. 시군구가 같은 자리로 묶인다. */
  readonly code: string;
  readonly name: string;
  readonly count: number;
  readonly shapeKeys: readonly string[];
  readonly opacity: number;
  /** 이 시도의 지역이 하나라도 켜져 있다. */
  readonly lit: boolean;
}

export interface AreaButton {
  readonly area: Area;
  readonly name: string;
  /** 이 지역 하나만 골랐을 때의 공고 수다. 시군구에는 함께 켜지는 시도 전체 제한 공고도 들어 있다. */
  readonly count: number;
  readonly on: boolean;
}

export function sidoViews({ facets, areas }: NoticeSummary): readonly SidoView[] {
  const heats = new Map(sidoHeats(facets.eligibilitySidos).map((heat) => [heat.id, heat.opacity]));
  const lit = new Set([...areas.picked, ...areas.added].map(({ sidoCode }) => sidoCode));
  return facets.eligibilitySidos.map(({ sido, shapeKeys, count }) => {
    const { id, sidoCode, sido: name } = areaOf(sido);
    return {
      code: sidoCode,
      name,
      count,
      shapeKeys,
      opacity: heats.get(id) ?? 0,
      lit: lit.has(sidoCode)
    };
  });
}

/** 처음 보일 시도다: 고른 지역, 없으면 공고가 가장 많은 시도. */
export function firstSido(summary: NoticeSummary): string | null {
  const picked = summary.areas.picked.find(({ sidoCode }) => sidoCode !== '');
  if (picked !== undefined) return picked.sidoCode;
  return sidoViews(summary).toSorted((left, right) => right.count - left.count)[0]?.code ?? null;
}

const litIds = ({ areas }: NoticeSummary): ReadonlySet<string> =>
  new Set([...areas.picked, ...areas.added].map(({ id }) => id));

/** 사용자가 뺀 시도 전체다. 시군구를 골라도 다시 켜지지 않는다. 최근 넣은 지역이라 다시 켜졌으면 뺀 것이 아니다. */
const isRemoved = (summary: NoticeSummary, wholeId: string): boolean =>
  summary.filter.search.without.includes(wholeId) && !litIds(summary).has(wholeId);

/** 시군구 단추의 건수에 그 시도 전체 제한 공고가 들었는지 말한다. 그런 제한이 적힌 공고가 없으면 할 말이 없다. */
export function countNote(summary: NoticeSummary, sidoCode: string | null): string | null {
  const whole = summary.basis.catalog.find(
    (area) => area.sidoCode === sidoCode && area.sigungu === null
  );
  if (whole === undefined) return null;
  const which = `${areaFullName(whole)}에서 참가할 수 있는 공고`;
  return isRemoved(summary, whole.id) ? `${which}는 뺀 건수예요` : `${which}도 포함한 건수예요`;
}

export function buttonsOf(
  summary: NoticeSummary,
  shown: readonly Area[],
  nameOf: (area: Area) => string
): readonly AreaButton[] {
  const { facets } = summary;
  const counts = new Map(facets.eligibilityAreas.map((cell) => [cell.area.codeValueId, cell]));
  const wholes = new Map(
    facets.eligibilityAreas
      .map(({ area, count }) => ({ ...areaOf(area), count }))
      .filter(({ sigungu }) => sigungu === null)
      .map((whole) => [whole.sidoCode, whole])
  );
  const countOf = ({ id, sidoCode }: Area): number => {
    const cell = counts.get(id);
    const whole = wholes.get(sidoCode);
    if (whole !== undefined && isRemoved(summary, whole.id)) return cell?.count ?? 0;
    // 이 지역만 적힌 공고가 없으면 칸이 오지 않는다. 골랐을 때 남는 것은 시도 전체 제한 공고다.
    return cell === undefined ? (whole?.count ?? 0) : (cell.countWithSido ?? cell.count);
  };
  const on = litIds(summary);
  return shown.map((area) => ({
    area,
    name: nameOf(area),
    count: countOf(area),
    on: on.has(area.id)
  }));
}

/** 다른 거름 때문에 0건이 된 시군구도 자리를 지킨다. 마감 전 공고가 모두 빠진 지역도 고른 것이면 여기서 뺄 수 있다. */
export function areaButtons(summary: NoticeSummary, sidoCode: string): readonly AreaButton[] {
  const { catalog, recent } = summary.basis;
  const known = new Map(
    [...summary.areas.picked, ...catalog, ...recent].map((area) => [area.id, area])
  );
  return buttonsOf(
    summary,
    [...known.values()].filter((area) => area.sidoCode === sidoCode),
    (area) => area.sigungu ?? areaFullName(area)
  ).toSorted(
    (left, right) =>
      Number(right.area.sigungu === null) - Number(left.area.sigungu === null) ||
      right.count - left.count
  );
}

export function recentButtons(summary: NoticeSummary): readonly AreaButton[] {
  return buttonsOf(summary, summary.basis.recent, areaFullName);
}

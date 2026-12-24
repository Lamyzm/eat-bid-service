/** @module 책임: 펼친 `참가 제한 지역`의 시도와 시군구 단추를 정한다. 시도 전체가 맨 앞이고 그다음은 공고가 많은 차례다. */
import type { NoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import { areaFullName, areaOf, type Area } from '@/app/(workspace)/work/_utils/areas';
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
  /** 참가 제한에 이 지역이 적힌 공고 수다. */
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

function buttonsOf(
  { facets, areas }: NoticeSummary,
  shown: readonly Area[],
  nameOf: (area: Area) => string
): readonly AreaButton[] {
  const counts = new Map(
    facets.eligibilityAreas.map(({ area, count }) => [area.codeValueId, count])
  );
  const on = new Set([...areas.picked, ...areas.added].map(({ id }) => id));
  return shown.map((area) => ({
    area,
    name: nameOf(area),
    count: counts.get(area.id) ?? 0,
    on: on.has(area.id)
  }));
}

/** 다른 거름 때문에 0건이 된 시군구도 자리를 지킨다. */
export function areaButtons(summary: NoticeSummary, sidoCode: string): readonly AreaButton[] {
  const { catalog, recent } = summary.basis;
  const known = new Map([...catalog, ...recent].map((area) => [area.id, area]));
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

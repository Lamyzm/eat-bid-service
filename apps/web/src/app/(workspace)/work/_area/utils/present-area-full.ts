/** @module 책임: 펼친 `참가 제한 지역`의 시도와, 한 시도의 시군구 타일(건수와 켜짐)을 정한다. */
import type { NoticeSummary } from '@/entities/open-notice/utils/notice-summary';
import { areaFullName, areaOf, type Area } from '@/entities/open-notice/utils/areas';
import type { Seat } from '@/entities/sido-map/utils/seat-picture';
import { formatCount } from '@/shared/lib/number-format';

import { areaCounts, isRemoved, litIds } from './area-counts';
import { seatAreas } from './area-seats';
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

export function buttonsOf(
  summary: NoticeSummary,
  shown: readonly Area[],
  nameOf: (area: Area) => string
): readonly AreaButton[] {
  const countOf = areaCounts(summary);
  const on = litIds(summary);
  return shown.map((area) => ({
    area,
    name: nameOf(area),
    count: countOf(area),
    on: on.has(area.id)
  }));
}

export interface AreaSeat {
  readonly code: string;
  readonly seat: Seat;
  /** 이름을 아직 모르면 null이다. 자리만 지킨다. */
  readonly button: AreaButton | null;
}

export interface SidoBoard {
  readonly name: string;
  /** 시도 전체 제한이다. 이름을 모르면 null이다. */
  readonly whole: AreaButton | null;
  readonly columns: number;
  readonly rows: number;
  readonly seats: readonly AreaSeat[];
  readonly note: string | null;
}

/** 시군구 건수에 그 시도 전체 제한 공고가 들었는지 말한다. 그런 공고가 없으면 할 말이 없다. */
function countNote(summary: NoticeSummary, whole: AreaButton | null): string | null {
  if (whole === null || whole.count === 0) return null;
  const which = `‘${whole.name}’ 공고 ${formatCount(whole.count)}`;
  return isRemoved(summary, whole.area.id)
    ? `${which}은 빼고 셌어요`
    : `시군구마다 ${which}을 함께 셌어요`;
}

/**
 * 한 시도의 시군구를 타일 자리에 앉힌다. 다른 거름 때문에 0건이 된 시군구도 자리를 지키고, 마감 전 공고가 모두 빠진 지역도 고른 것이면 여기서 뺄 수 있다.
 *
 * @param named 마감 전 공고에 없는 시군구의 이름을 찾을 지역이다.
 */
export function sidoBoard(
  summary: NoticeSummary,
  sidoCode: string,
  named: readonly Area[]
): SidoBoard {
  const { catalog, recent } = summary.basis;
  const known = [...named, ...summary.areas.picked, ...catalog, ...recent].filter(
    (area) => area.sidoCode === sidoCode
  );
  const sigungus = new Map(
    known.filter(({ sigungu }) => sigungu !== null).map((area) => [area.code, area])
  );
  const buttons = new Map(
    buttonsOf(summary, [...sigungus.values()], ({ sigungu }) => sigungu ?? '').map((button) => [
      button.area.code,
      button
    ])
  );
  const [whole = null] = buttonsOf(
    summary,
    known.filter(({ sigungu }) => sigungu === null).slice(0, 1),
    areaFullName
  );
  const { columns, rows, seats } = seatAreas(sidoCode, [...sigungus.keys()]);
  return {
    name: sidoViews(summary).find(({ code }) => code === sidoCode)?.name ?? '',
    whole,
    columns,
    rows,
    seats: [...seats].map(([code, seat]) => ({ code, seat, button: buttons.get(code) ?? null })),
    note: seats.size === 0 ? null : countNote(summary, whole)
  };
}

/** 지역으로 거르면 참가제한지역이 적히지 않은 공고가 빠진다. 거르지 않으면 이미 목록에 있어 고를 것이 없다. */
export function unknownArea({
  areas,
  facets,
  filter: { search }
}: NoticeSummary): { readonly count: number; readonly on: boolean } | null {
  const count = facets.eligibilityUnobserved;
  const on = search.areaUnknown;
  return areas.ids.length === 0 || (count === 0 && !on) ? null : { count, on };
}

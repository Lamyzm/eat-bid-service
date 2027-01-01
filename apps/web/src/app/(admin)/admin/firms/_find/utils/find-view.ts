/**
 * @module 책임: 전국 업체 줄과 주소의 조건에서 화면이 그릴 것을 정한다 — 고를 수 있는 묶음과 수, 지역·품목마다의 업체 수, 고른 곳과 그 목록(#1676).
 */
import type {
  OperatorFirmListRule,
  OperatorFirmListV1Response,
  OperatorFirmSetAsideReason,
  OperatorSeatsV1Response
} from '@/api/operator';
import { seatCustomerName } from '@/app/(admin)/admin/_utils/seat-names';
import {
  EVERY_PLACE,
  FIRM_GROUPS,
  SET_ASIDE_REASONS,
  placeKey,
  type FirmGroup,
  type FirmListSearch,
  type FirmSort,
  type FirmView
} from '@/app/(admin)/admin/firms/_utils/firm-list-search';

import { nameKeyOf, type FirmRow } from './firm-rows';
import { sortFirms } from './sort-firms';

/**
 * 업체를 묶을 수 있는지다. `no-rule`은 기준을 정하지 않아 모든 업체만 볼 수 있고, `few-uncounted`는 높은 투찰을 아직 세지 않아 낙찰이 적은 업체만 가를 수
 * 없다.
 */
export type Grouping = 'ready' | 'no-rule' | 'few-uncounted';

export function groupingOf(response: OperatorFirmListV1Response): Grouping {
  if (response.rule === null) return 'no-rule';
  return response.countedHighBidFloorMultiplier === null ? 'few-uncounted' : 'ready';
}

/** 기준의 배수를 바꾼 뒤 아직 그 배수로 세지 않았다. */
export function awaitsRecount({
  rule,
  countedHighBidFloorMultiplier: counted
}: OperatorFirmListV1Response): boolean {
  return rule !== null && counted !== null && rule.highBidFloorMultiplier !== counted;
}

const OPEN_GROUPS: Readonly<Record<Grouping, readonly FirmGroup[]>> = {
  ready: FIRM_GROUPS,
  'no-rule': ['all'],
  'few-uncounted': ['many', 'all']
};

const IN_GROUP: Readonly<Record<FirmGroup, (row: FirmRow) => boolean>> = {
  both: ({ firm }) => firm.standing?.bidsMany === true && firm.standing.awardedFew === true,
  many: ({ firm }) => firm.standing?.bidsMany === true,
  few: ({ firm }) => firm.standing?.awardedFew === true,
  all: () => true
};

export function inGroup(group: FirmGroup, row: FirmRow): boolean {
  return IN_GROUP[group](row);
}

/** 평균과 견준 값이 없으면 그 순서로 세울 수 없어 투찰이 많은 순으로 시작한다. */
export function firstSort(grouping: Grouping): FirmSort {
  return grouping === 'ready'
    ? { key: 'share', descending: false }
    : { key: 'bids', descending: true };
}

/** 지역·품목 한 곳과 지금 묶음에서 그곳에 드는 업체 수다. */
export interface PlaceCount {
  readonly key: string;
  readonly name: string;
  readonly count: number;
  /** 그 자리에 든 고객의 이름들이다. 고객이 없으면 null이다. */
  readonly customers: string | null;
}

export type OccupiedPlaces = ReadonlyMap<string, string>;

export function occupiedPlaces(response: OperatorSeatsV1Response): OccupiedPlaces {
  return new Map(
    response.occupied.map(({ areaCodeValueId, item, accounts }) => [
      placeKey(areaCodeValueId, item),
      accounts.map(({ name }) => seatCustomerName(name)).join(', ')
    ])
  );
}

function countPlaces(rows: readonly FirmRow[], occupied: OccupiedPlaces): readonly PlaceCount[] {
  const counts = new Map<string, { name: string; count: number }>();
  for (const { places } of rows) {
    for (const { key, name } of places) {
      const seen = counts.get(key);
      if (seen === undefined) counts.set(key, { name, count: 1 });
      else seen.count += 1;
    }
  }
  return [...counts]
    .map(([key, { name, count }]) => ({ key, name, count, customers: occupied.get(key) ?? null }))
    .toSorted(
      (left, right) => right.count - left.count || left.name.localeCompare(right.name, 'ko')
    );
}

export interface FindView {
  readonly grouping: Grouping;
  /** 켜고 끌 수 있는 빼는 까닭이다. */
  readonly reasons: readonly OperatorFirmSetAsideReason[];
  readonly group: FirmGroup;
  /** 고를 수 없는 묶음은 null이다. 0곳이 아니다. */
  readonly groupCounts: Readonly<Record<FirmGroup, number | null>>;
  /** 지금 묶음의 업체 수다. 두 곳에 드는 업체도 한 번만 센다. */
  readonly total: number;
  readonly free: readonly PlaceCount[];
  readonly occupied: readonly PlaceCount[];
  /** 고른 곳이다. null이면 전체다. 조건을 바꿔 업체가 없어진 곳은 0곳으로 남는다. */
  readonly place: PlaceCount | null;
  readonly searching: boolean;
  /** 줄마다 지역과 품목이 다르다. 전체를 보거나 이름으로 찾을 때다. */
  readonly mixed: boolean;
  /** 고른 곳의 모든 업체다. 점 그래프가 묶음 밖의 업체까지 그린다. */
  readonly scope: readonly FirmRow[];
  /** 목록과 표에 세운 업체다. 이름으로 찾을 때는 뺀 업체도 나온다. */
  readonly listed: readonly FirmRow[];
  readonly sort: FirmSort;
  /** 점 그래프로 볼 수 있는지다. 평균과 견준 값이 없으면 점을 놓을 자리가 없고, 이름으로 찾은 몇 곳은 그림으로 견줄 것이 없다. */
  readonly dotsOpen: boolean;
  /** 지금 보이는 보기다. 점 그래프를 볼 수 없으면 목록이고, 주소의 고른 보기는 그대로 둔다. */
  readonly shape: FirmView;
}

function kept(row: FirmRow, shown: readonly OperatorFirmSetAsideReason[]): boolean {
  return row.firm.setAside.every((reason) => shown.includes(reason));
}

export function findView(input: {
  readonly rows: readonly FirmRow[];
  readonly grouping: Grouping;
  readonly reasons: readonly OperatorFirmSetAsideReason[];
  readonly occupied: OccupiedPlaces;
  readonly search: FirmListSearch;
}): FindView {
  const { rows, grouping, search } = input;
  const open = OPEN_GROUPS[grouping];
  const group = open.includes(search.group) ? search.group : (open[0] ?? 'all');
  const wide = rows.filter((row) => kept(row, search.shown));
  const pool = wide.filter((row) => inGroup(group, row));
  const places = countPlaces(pool, input.occupied);
  const free = places.filter(({ customers }) => customers === null);
  const place =
    search.place === EVERY_PLACE ? null : (pickedPlace() ?? free[0] ?? places[0] ?? null);
  const scope =
    place === null ? wide : wide.filter((row) => row.places.some(({ key }) => key === place.key));
  const nameKey = nameKeyOf(search.q);
  const searching = nameKey !== '';
  const sort = search.sort ?? firstSort(grouping);
  const dotsOpen = grouping === 'ready' && !searching;
  const found = searching
    ? rows.filter((row) => row.nameKey.includes(nameKey))
    : scope.filter((row) => inGroup(group, row));
  return {
    grouping,
    reasons: input.reasons,
    group,
    groupCounts: {
      both: countOf('both'),
      many: countOf('many'),
      few: countOf('few'),
      all: countOf('all')
    },
    total: pool.length,
    free,
    occupied: places.filter(({ customers }) => customers !== null),
    place,
    searching,
    mixed: searching || place === null,
    scope,
    listed: sortFirms(found, sort),
    sort,
    dotsOpen,
    shape: search.view === 'dots' && !dotsOpen ? 'list' : search.view
  };

  /** 고르지 않았거나 어느 업체도 넣지 않는 곳이면 null이고, 가장 많은 곳에서 시작한다. 고객이 이미 있는 곳에서는 시작하지 않는다. */
  function pickedPlace(): PlaceCount | null {
    const { place: key } = search;
    if (key === null) return null;
    const counted = places.find((candidate) => candidate.key === key);
    if (counted !== undefined) return counted;
    // 조건을 바꿔 그곳의 업체가 모두 빠졌다. 다른 곳을 대신 보이면 무엇을 보고 있는지 모르게 된다.
    const known = rows.flatMap((row) => row.places).find((candidate) => candidate.key === key);
    return known === undefined
      ? null
      : { key, name: known.name, count: 0, customers: input.occupied.get(key) ?? null };
  }

  function countOf(candidate: FirmGroup): number | null {
    return open.includes(candidate) ? wide.filter((row) => inGroup(candidate, row)).length : null;
  }
}

/** 기준을 정하지 않으면 뒤의 세 까닭은 어느 업체에도 붙지 않고, 빼는 지역을 적지 않으면 그 까닭도 붙지 않는다. */
export function reasonsOf(
  rule: OperatorFirmListRule | null
): readonly OperatorFirmSetAsideReason[] {
  if (rule === null) return SET_ASIDE_REASONS.slice(0, 2);
  return rule.excludedAreaCodeValueIds.length > 0
    ? SET_ASIDE_REASONS
    : SET_ASIDE_REASONS.filter((reason) => reason !== 'excluded-area');
}

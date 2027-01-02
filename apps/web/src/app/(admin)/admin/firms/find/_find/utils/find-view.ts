/**
 * @module 책임: 전국 업체 줄과 주소의 조건에서 화면이 그릴 것을 정한다 — 고를 수 있는 묶음과 수, 지역·품목마다의 업체 수, 고른 곳과 그 목록(#1676).
 */
import type {
  OperatorFirmListV1Response,
  OperatorFirmSetAsideReason,
  OperatorSeatsV1Response
} from '@/api/operator';
import { seatCustomerName } from '@/app/(admin)/admin/_utils/seat-names';
import { placeKey } from '@/app/(admin)/admin/firms/_listed-firm/utils/place';
import {
  EVERY_PLACE,
  FIRM_GROUPS,
  type ContactFilter,
  type FirmGroup,
  type FirmListSearch,
  type FirmSort,
  type FirmSortKey,
  type FirmView
} from '@/app/(admin)/admin/firms/find/_utils/firm-list-search';

import { fitsContact } from './contacts';
import { nameKeyOf, type FirmRow } from './firm-rows';
import { kept, setAsideCounts, type SetAsideCounts } from './set-aside';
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

/**
 * 연락 조건을 켜면 먼저 연락할 업체나 방금 연락한 업체부터 본다. 평균과 견준 값이 없으면 그 순서로 세울 수 없어 투찰이 많은 순으로 시작한다.
 */
function firstSort(grouping: Grouping, contact: readonly ContactFilter[]): FirmSort {
  if (contact.includes('due')) return { key: 'next-contact', descending: false };
  if (contact.includes('contacted')) return { key: 'last-contact', descending: true };
  return grouping === 'ready'
    ? { key: 'share', descending: false }
    : { key: 'bids', descending: true };
}

const CONTACT_SORTS: readonly FirmSortKey[] = ['last-contact', 'next-contact'];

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
  /** 지금 묶음과 지역에서 까닭마다 켜고 끌 때 달라지는 업체 수다. 이름으로 찾을 때는 뺀 업체도 나와 null이다. */
  readonly reasonCounts: SetAsideCounts | null;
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
  /** 지금 조건에서 순서를 고르지 않았을 때의 순서다. */
  readonly firstSort: FirmSort;
  /** 통화 목록을 읽어 연락 조건과 연락 순서를 쓸 수 있는지다. */
  readonly contactsRead: boolean;
  /** 전화번호가 있는 업체를 읽어 그 조건을 쓸 수 있는지다. */
  readonly phonesRead: boolean;
  /** 추천이 나오는 공고를 센 결과라 그 비율을 보이고 그 순서로 세울 수 있는지다. */
  readonly recommendableCounted: boolean;
  /** 점 그래프로 볼 수 있는지다. 평균과 견준 값이 없으면 점을 놓을 자리가 없고, 이름으로 찾은 몇 곳은 그림으로 견줄 것이 없다. */
  readonly dotsOpen: boolean;
  /** 지금 보이는 보기다. 점 그래프를 볼 수 없으면 목록이고, 주소의 고른 보기는 그대로 둔다. */
  readonly shape: FirmView;
}

export function findView(input: {
  readonly rows: readonly FirmRow[];
  readonly grouping: Grouping;
  readonly reasons: readonly OperatorFirmSetAsideReason[];
  readonly occupied: OccupiedPlaces;
  readonly contactsRead: boolean;
  readonly phonesRead: boolean;
  readonly recommendableCounted: boolean;
  readonly search: FirmListSearch;
}): FindView {
  const { rows, grouping, contactsRead, phonesRead, recommendableCounted } = input;
  // 연락을 읽지 못했으면 연락 조건이 켜진 주소도 그 조건 없이 읽는다. 연락한 업체가 한 곳도 없는 것으로 보이지 않게 한다.
  const search = contactsRead ? input.search : { ...input.search, contact: [] };
  const open = OPEN_GROUPS[grouping];
  const group = open.includes(search.group) ? search.group : (open[0] ?? 'all');
  // 전화번호 목록을 읽지 못했으면 연락 조건과 같이 그 조건 없이 읽는다.
  const onlyPhone = phonesRead && search.phone;
  const inContact = rows.filter(
    (row) => fitsContact(row.contact, search.contact) && (!onlyPhone || row.hasPhone)
  );
  const wide = inContact.filter((row) => kept(row, search.shown));
  const pool = wide.filter((row) => inGroup(group, row));
  const places = countPlaces(pool, input.occupied);
  const free = places.filter(({ customers }) => customers === null);
  const place =
    search.place === EVERY_PLACE ? null : (pickedPlace() ?? free[0] ?? places[0] ?? null);
  const inPlace = (row: FirmRow) =>
    place === null || row.places.some(({ key }) => key === place.key);
  const scope = wide.filter(inPlace);
  const nameKey = nameKeyOf(search.q);
  const searching = nameKey !== '';
  const first = firstSort(grouping, search.contact);
  const sort =
    search.sort === null ||
    (!contactsRead && CONTACT_SORTS.includes(search.sort.key)) ||
    (!recommendableCounted && search.sort.key === 'recommendable')
      ? first
      : search.sort;
  const dotsOpen = grouping === 'ready' && !searching;
  const found = searching
    ? rows.filter((row) => row.nameKey.includes(nameKey))
    : scope.filter((row) => inGroup(group, row));
  return {
    grouping,
    reasons: input.reasons,
    reasonCounts: searching
      ? null
      : setAsideCounts(
          inContact.filter((row) => inPlace(row) && inGroup(group, row)),
          search.shown
        ),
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
    firstSort: first,
    contactsRead,
    phonesRead,
    recommendableCounted,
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

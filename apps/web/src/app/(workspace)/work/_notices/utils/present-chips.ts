/** @module 책임: 표 위의 두 가지 칩 — 누르면 걸리는 거름(건수와 함께)과 이미 고른 조건(누르면 빠진다) — 을 정한다. 건수는 모두 눌렀을 때의 목록 수다. */
import type { NoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import {
  areaFullName,
  areaShortName,
  toggleArea,
  type Area
} from '@/app/(workspace)/work/_utils/areas';
import { shortDay } from '@/app/(workspace)/work/_utils/day-text';
import type { NoticeSearch } from '@/app/(workspace)/work/_utils/notice-search';

/** 칩을 눌렀을 때 주소에 적을 것이다. */
type Patch = Partial<NoticeSearch>;

export interface FilterChip {
  readonly key: string;
  readonly label: string;
  readonly count: number;
  readonly on: boolean;
  readonly patch: Patch;
}

export interface ConditionChip {
  readonly key: string;
  readonly label: string;
  readonly patch: Patch;
}

const RECENT_NAMES_SHOWN = 2;

/** `최근 넣은 창원시, 김해시 외 2`. */
export function recentLabel(areas: readonly Area[]): string {
  const names = areas.slice(0, RECENT_NAMES_SHOWN).map(areaShortName).join(', ');
  const rest = areas.length - RECENT_NAMES_SHOWN;
  return `최근 넣은 ${names}${rest > 0 ? ` 외 ${rest}` : ''}`;
}

export function filterChips({
  filter: { search },
  areas,
  basis,
  facets
}: NoticeSummary): readonly FilterChip[] {
  const { fresh, rebid, floor } = search;
  const floorCount = (rate: '90' | '88') =>
    facets.floorRates.find(({ floorRate }) => floorRate === rate)?.count ?? 0;
  const recentOn = areas.kind === 'recent' && search.without.length === 0;
  return [
    ...(basis.recent.length === 0
      ? []
      : [
          {
            key: 'recent',
            label: recentLabel(basis.recent),
            count: facets.areaSetCount ?? 0,
            on: recentOn,
            patch: { area: recentOn ? [] : null, without: [], areaUnknown: false }
          }
        ]),
    {
      key: 'fresh',
      label: '오늘 올라온',
      count: facets.announcedToday,
      on: fresh,
      patch: { fresh: !fresh }
    },
    {
      key: 'rebid',
      label: '재공고',
      count: facets.changeKinds.find(({ changeKind }) => changeKind === 'rebid')?.count ?? 0,
      on: rebid,
      patch: { rebid: !rebid }
    },
    ...(['90', '88'] as const).map((rate) => ({
      key: `floor-${rate}`,
      label: `하한율 ${rate}%`,
      count: floorCount(rate),
      on: floor === rate,
      patch: { floor: floor === rate ? null : rate }
    }))
  ];
}

/** 넣은 기록이 없어 지역으로 거르지 못한 처음 목록이다. 사용자가 고른 전국과는 다른 사실이다. */
export const widenedForNoRecord = ({ areas, basis, filter }: NoticeSummary): boolean =>
  areas.kind === 'nationwide' && basis.recent.length === 0 && filter.search.area === null;

/** 지역이나 품목으로 거르면 그 칸이 적히지 않은 공고가 빠진다. 몇 건이 빠졌는지 보이고 눌러 함께 본다. */
export function includeChips({
  filter: { search },
  areas,
  facets
}: NoticeSummary): readonly FilterChip[] {
  const { areaUnknown, itemUnknown } = search;
  return [
    ...(areas.ids.length === 0
      ? []
      : [
          {
            key: 'area-unknown',
            label: '참가제한지역 모름',
            count: facets.eligibilityUnobserved,
            on: areaUnknown,
            patch: { areaUnknown: !areaUnknown }
          }
        ]),
    ...(search.item.length === 0
      ? []
      : [
          {
            key: 'item-unknown',
            label: '품목 미표시',
            count: facets.itemUnobserved,
            on: itemUnknown,
            patch: { itemUnknown: !itemUnknown }
          }
        ])
  ];
}

export function conditionChips({ filter, areas }: NoticeSummary): readonly ConditionChip[] {
  const { search, today } = filter;
  const choice = { chosen: search.area, without: search.without };
  // 최근 넣은 지역은 앞의 칩 하나가 말한다. 그 때문에 함께 켜진 시도 전체만 따로 보이고 뺄 수 있다.
  const shown = areas.kind === 'recent' ? areas.added : [...areas.picked, ...areas.added];
  return [
    ...shown.map((area) => {
      const next = toggleArea(choice, areas, area);
      return {
        key: `area-${area.id}`,
        label: areaFullName(area),
        patch: { area: next.chosen, without: next.without }
      };
    }),
    ...search.item.map((item) => ({
      key: `item-${item}`,
      label: item,
      patch: { item: search.item.filter((other) => other !== item) }
    })),
    ...(search.day === null
      ? []
      : [
          {
            key: 'day',
            label: `${search.day === today ? '오늘' : shortDay(search.day, today)}${search.hour === null ? '' : ` ${search.hour}시`} 마감`,
            patch: { day: null, hour: null }
          }
        ])
  ];
}

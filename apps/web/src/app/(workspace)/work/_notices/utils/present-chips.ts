/** @module 책임: 표 위의 두 가지 칩 — 누르면 걸리는 거름(건수와 함께)과 이미 고른 조건(누르면 빠진다) — 을 정한다. 건수는 모두 눌렀을 때의 목록 수다. */
import { itemsName } from '@/app/(workspace)/work/_utils/items';
import {
  areaChange,
  EVERY_ITEM,
  toggleItemUnknown
} from '@/app/(workspace)/work/_utils/notice-change';
import type { NoticeSummary } from '@/app/(workspace)/work/_utils/notice-summary';
import {
  areaFullName,
  areaShortName,
  toggleArea,
  type Area,
  type AreaChoice
} from '@/app/(workspace)/work/_utils/areas';
import { shortDay } from '@/app/(workspace)/work/_utils/day-text';
import type { NoticeSearch } from '@/app/(workspace)/work/_utils/notice-search';

/** 칩을 눌렀을 때 주소에 적을 것이다. */
type Patch = Partial<NoticeSearch>;

export interface FilterChip {
  readonly key: string;
  readonly label: string;
  /** 앞 칩에 붙여 세울 때 보이는 짧은 이름이다. 읽어 주는 이름은 `label` 그대로다. */
  readonly joined?: string;
  readonly count: number;
  /** 이 칩에 적힐 수 있는 가장 큰 수다. 그 폭을 비워 두어 수가 바뀔 때 옆 칩이 밀리지 않는다. */
  readonly most: number;
  readonly on: boolean;
  readonly patch: Patch;
}

export interface ConditionChip {
  readonly key: string;
  readonly label: string;
  readonly patch: Patch;
}

/** `최근 넣은 지역 창원시 외 2곳`. 이름을 둘 적으면 1366 창에서 뒤의 칩이 잘린다. 나머지 이름은 `참가 제한 지역` 칸에 있다. */
export function recentLabel(areas: readonly Area[]): string {
  const names = areas.slice(0, 1).map(areaShortName).join();
  const rest = areas.length - 1;
  return `최근 넣은 지역 ${names}${rest > 0 ? ` 외 ${rest}곳` : ''}`;
}

/**
 * 누르면 지역 모름을 뺀 목록이 되므로 그 수를 적는다. 서버는 지역 모름을 빼 달라고 하지 않은 요청에서는 그 공고까지 함께 센다(전국이거나 `참가제한지역 모름`을 켠
 * 동안이 그때다).
 */
function recentCount(
  { areaSetCount, eligibilityUnobserved }: NoticeSummary['facets'],
  counted: boolean
): number {
  return Math.max(0, (areaSetCount ?? 0) - (counted ? eligibilityUnobserved : 0));
}

const rebidCount = ({ changeKinds }: NoticeSummary['facets']) =>
  changeKinds.find(({ changeKind }) => changeKind === 'rebid')?.count ?? 0;
const floorCount = ({ floorRates }: NoticeSummary['facets'], rate: '90' | '88') =>
  floorRates.find(({ floorRate }) => floorRate === rate)?.count ?? 0;

/** 최근 넣은 지역을 하나도 빼지 않고 보고 있다. 함께 켜진 시도 전체를 뺐으면 칩에 적힌 수의 목록이 아니다. */
const wholeRecent = ({ areas, recentIds }: NoticeSummary): boolean =>
  areas.kind === 'recent' && areas.ids.length === recentIds.length;

export function filterChips(summary: NoticeSummary): readonly FilterChip[] {
  const {
    filter: { search },
    basis,
    open,
    facets,
    unknownCounted
  } = summary;
  const { fresh, rebid, floor } = search;
  const recentOn = wholeRecent(summary);
  return [
    ...(basis.recent.length === 0
      ? []
      : [
          {
            key: 'recent',
            label: recentLabel(basis.recent),
            count: recentCount(facets, unknownCounted),
            most: open.total,
            on: recentOn,
            patch: { area: recentOn ? [] : null, without: [], areaUnknown: false }
          }
        ]),
    {
      key: 'fresh',
      label: '오늘 올라온',
      count: facets.announcedToday,
      most: open.facets.announcedToday,
      on: fresh,
      patch: { fresh: !fresh }
    },
    {
      key: 'rebid',
      label: '재공고',
      count: rebidCount(facets),
      most: rebidCount(open.facets),
      on: rebid,
      patch: { rebid: !rebid }
    },
    ...(['90', '88'] as const).map((rate) => ({
      key: `floor-${rate}`,
      label: `하한율 ${rate}%`,
      ...(rate === '88' ? { joined: '88%' } : {}),
      count: floorCount(facets, rate),
      most: floorCount(open.facets, rate),
      on: floor === rate,
      patch: { floor: floor === rate ? null : rate }
    }))
  ];
}

/** 넣은 기록이 없어 지역으로 거르지 못한 목록이다. 넣은 지역이 있는 사용자가 고른 전국과는 다른 사실이다. */
export const widenedForNoRecord = ({ areas, basis }: NoticeSummary): boolean =>
  areas.kind === 'nationwide' && basis.recent.length === 0;

/** 지역이나 품목으로 거르면 그 칸이 적히지 않은 공고가 빠진다. 몇 건이 빠졌는지 보이고 눌러 함께 본다. `최근 넣은 지역`을 켜고 끌 때마다 생기고 없어지는 지역 칩을 뒤에 두어 앞의 칩이 움직이지 않게 한다. */
export function includeChips({
  filter: { search, items },
  areas,
  open,
  facets
}: NoticeSummary): readonly FilterChip[] {
  const { areaUnknown } = search;
  return [
    ...(items.picked.length === 0
      ? []
      : [
          {
            key: 'item-unknown',
            label: '품목 미표시',
            count: facets.itemUnobserved,
            most: open.facets.itemUnobserved,
            on: items.unknown,
            patch: toggleItemUnknown(items, search)
          }
        ]),
    ...(areas.ids.length === 0
      ? []
      : [
          {
            key: 'area-unknown',
            label: '참가제한지역 모름',
            count: facets.eligibilityUnobserved,
            most: open.facets.eligibilityUnobserved,
            on: areaUnknown,
            patch: { areaUnknown: !areaUnknown }
          }
        ])
  ];
}

/** 고른 지역이 둘 이상이면 한 칩으로 묶는다. 하나씩 세우면 1366 창에서 뒤의 조건이 줄 밖으로 밀린다. 하나씩 빼는 일은 `참가 제한 지역` 칸에서 한다. 품목도 같다. */
function areaChips(summary: NoticeSummary): readonly ConditionChip[] {
  const {
    filter: { search },
    areas,
    basis
  } = summary;
  const choice = { chosen: search.area, without: search.without };
  const chip = (
    key: string,
    [first, ...rest]: readonly Area[],
    withoutAll: AreaChoice
  ): readonly ConditionChip[] =>
    first === undefined
      ? []
      : [
          {
            key,
            label: `${areaFullName(first)}${rest.length > 0 ? ` 외 ${rest.length}곳` : ''}`,
            patch: areaChange(
              rest.length > 0 ? withoutAll : toggleArea(choice, areas, first, basis),
              basis
            )
          }
        ];
  return [
    // 최근 넣은 지역은 앞의 칩 하나가 말하고, 함께 켜진 시도 전체만 따로 보인다. 그 전체를 빼면 앞의 칩이 꺼지므로 남은 지역을 여기서 말한다.
    ...(wholeRecent(summary)
      ? []
      : chip('areas', areas.picked, {
          chosen: areas.kind === 'recent' ? [] : null,
          without: []
        })),
    ...chip('sidos', areas.added, {
      ...choice,
      without: [...new Set([...choice.without, ...areas.added.map(({ id }) => id)])]
    })
  ];
}

export function conditionChips(summary: NoticeSummary): readonly ConditionChip[] {
  const { search, items, today } = summary.filter;
  const picked = itemsName(items.picked);
  return [
    ...areaChips(summary),
    ...(picked === null ? [] : [{ key: 'items', label: picked, patch: EVERY_ITEM }]),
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

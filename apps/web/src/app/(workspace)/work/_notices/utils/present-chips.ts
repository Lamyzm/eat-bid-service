/** @module 책임: 목록의 이름과, 걸려 있는 거름(누르면 빠진다)과 `조건` 판에서 켜고 끄는 거름(건수와 함께)을 정한다. */
import { itemsName } from '@/entities/open-notice/utils/items';
import {
  areaChange,
  areaToggle,
  EVERY_ITEM,
  toggleItemUnknown
} from '@/app/(workspace)/work/_utils/notice-change';
import type { NoticeSummary } from '@/entities/open-notice/utils/notice-summary';
import {
  areaFullName,
  areaShortName,
  type Area,
  type AreaChoice
} from '@/entities/open-notice/utils/areas';
import { shortDay } from '@/app/(workspace)/work/_utils/day-text';
import type { NoticeSearch } from '@/entities/open-notice/utils/notice-search';

/** 칩을 눌렀을 때 주소에 적을 것이다. */
type Patch = Partial<NoticeSearch>;

export interface FilterChip {
  readonly key: string;
  readonly label: string;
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

const dayLabel = ({ search, today }: NoticeSummary['filter'], day: string) =>
  `${day === today ? '오늘' : shortDay(day, today)}${search.hour === null ? '' : ` ${search.hour}시`} 마감`;

const rebidCount = ({ changeKinds }: NoticeSummary['facets']) =>
  changeKinds.find(({ changeKind }) => changeKind === 'rebid')?.count ?? 0;
const floorCount = ({ floorRates }: NoticeSummary['facets'], rate: '90' | '88') =>
  floorRates.find(({ floorRate }) => floorRate === rate)?.count ?? 0;

/** 최근 넣은 지역을 하나도 빼지 않고 보고 있다. 함께 켜진 시도 전체를 뺐으면 칩에 적힌 수의 목록이 아니다. */
const wholeRecent = ({ areas, recentIds }: NoticeSummary): boolean =>
  areas.kind === 'recent' && areas.ids.length === recentIds.length;

/** `조건` 판에서 켜고 끄는 거름이다. 수는 켰을 때의 목록 수다. */
export function optionChips({
  filter: { search },
  areas,
  open,
  facets
}: NoticeSummary): readonly FilterChip[] {
  const { fresh, rebid, floor, areaUnknown } = search;
  return [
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
      count: floorCount(facets, rate),
      most: floorCount(open.facets, rate),
      on: floor === rate,
      patch: { floor: floor === rate ? null : rate }
    })),
    // 지역으로 거르면 참가제한지역이 적히지 않은 공고가 빠진다. 몇 건이 빠졌는지 보이고 눌러 함께 본다.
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

/** 넣은 기록이 없어 지역으로 거르지 못한 목록이다. 넣은 지역이 있는 사용자가 고른 전국과는 다른 사실이다. */
export const widenedForNoRecord = ({ areas, basis }: NoticeSummary): boolean =>
  areas.kind === 'nationwide' && basis.recent.length === 0;

/** 품목으로 거르면 품목이 적히지 않은 공고가 빠진다. 몇 건인지 늘 보이고, 눌러 함께 보거나 뺀다. */
export function itemUnknownChip({
  filter: { search, items },
  open,
  facets
}: NoticeSummary): FilterChip | null {
  return items.picked.length === 0
    ? null
    : {
        key: 'item-unknown',
        label: '품목 미표시',
        count: facets.itemUnobserved,
        most: open.facets.itemUnobserved,
        on: items.unknown,
        patch: toggleItemUnknown(items, search)
      };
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
            patch: rest.length > 0 ? areaChange(withoutAll, basis) : areaToggle(summary, first)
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

/** 지금 걸려 있는 거름이다. 지역과 품목이 먼저이고, 나머지는 날·찾는 이름·`조건` 판에서 켠 것의 차례다. */
export function appliedChips(summary: NoticeSummary): readonly ConditionChip[] {
  const { search, items } = summary.filter;
  const picked = itemsName(items.picked);
  const written = search.q.trim();
  return [
    ...(wholeRecent(summary) && summary.basis.recent.length > 0
      ? [
          {
            key: 'recent',
            label: recentLabel(summary.basis.recent),
            patch: { area: [], without: [], areaUnknown: false }
          }
        ]
      : []),
    ...areaChips(summary),
    ...(picked === null ? [] : [{ key: 'items', label: picked, patch: EVERY_ITEM }]),
    ...(search.day === null
      ? []
      : [
          {
            key: 'day',
            label: dayLabel(summary.filter, search.day),
            patch: { day: null, hour: null }
          }
        ]),
    ...(written === '' ? [] : [{ key: 'q', label: `이름에 ‘${written}’`, patch: { q: '' } }]),
    ...optionChips(summary).filter(({ on }) => on)
  ];
}

/** 최근 넣은 지역을 직접 꺼서 전국을 보고 있다. 처음 목록으로 돌아가는 단추를 둔다. */
export const widenedByChoice = ({ areas, basis, filter }: NoticeSummary): boolean =>
  areas.kind === 'nationwide' && basis.recent.length > 0 && filter.items.picked.length === 0;

/** 목록의 이름이다. 수는 따로 적는다. */
export function listName(summary: NoticeSummary): string {
  const { day } = summary.filter.search;
  if (widenedForNoRecord(summary)) return '전국 공고';
  if (day !== null) return dayLabel(summary.filter, day);
  return widenedByChoice(summary) ? '전체 공고' : '마감 전';
}

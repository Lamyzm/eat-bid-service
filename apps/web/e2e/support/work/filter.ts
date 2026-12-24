/** 공개 목록·요약 계약의 거름을 시험 자료에 다시 적은 것이다. 칩과 막대의 수가 눌렀을 때 목록과 같은지 보는 시험도 이 셈을 쓴다. */
import type {
  OpenAuctionListQuery,
  OpenAuctionSummaryQuery
} from '@eatbid/contracts/api/v1/auctions';

import type { WorkNotice } from './notices';

export type NoticeNarrowing = Pick<
  OpenAuctionListQuery & OpenAuctionSummaryQuery,
  | 'eligibilityArea'
  | 'eligibilityUnknown'
  | 'items'
  | 'itemUnknown'
  | 'q'
  | 'closesOn'
  | 'closesHour'
  | 'announcedOn'
  | 'floorRate'
  | 'changeKind'
>;

/** 칸 하나가 쓰는 조건들이다. 칸마다의 건수는 그 칸의 조건만 빼고 센다. */
const AXES = {
  area: ['eligibilityArea', 'eligibilityUnknown'],
  item: ['items', 'itemUnknown'],
  day: ['closesOn', 'closesHour'],
  hour: ['closesOn', 'closesHour'],
  fresh: ['announcedOn'],
  floor: ['floorRate'],
  kind: ['changeKind']
} as const satisfies Record<string, readonly (keyof NoticeNarrowing)[]>;

const CHANGE_CODES = { rebid: '003', amended: '001' } as const;

function inArea({ wire }: WorkNotice, query: NoticeNarrowing): boolean {
  if (query.eligibilityArea === undefined) return true;
  if (wire.eligibilityAreas === null) return query.eligibilityUnknown !== 'exclude';
  return wire.eligibilityAreas.some((area) => query.eligibilityArea!.includes(area.codeValueId));
}

function hasItem({ items }: WorkNotice, query: NoticeNarrowing): boolean {
  if (query.items === undefined) return true;
  return items.length === 0
    ? query.itemUnknown === 'include'
    : items.some((item) => query.items!.includes(item));
}

const saysWords = ({ wire }: WorkNotice, q: string | undefined) =>
  (q ?? '')
    .split(/\s+/)
    .every((word) =>
      [wire.title, wire.organization?.label, wire.displayBidNo].some((text) => text?.includes(word))
    );

export function matches(notice: WorkNotice, query: NoticeNarrowing): boolean {
  const { wire, closesOn, closesHour, announcedOn } = notice;
  return (
    inArea(notice, query) &&
    hasItem(notice, query) &&
    saysWords(notice, query.q) &&
    (query.closesOn === undefined || closesOn === query.closesOn) &&
    (query.closesHour === undefined || closesHour === query.closesHour) &&
    (query.announcedOn === undefined || announcedOn === query.announcedOn) &&
    (query.floorRate === undefined ||
      wire.floorRate === null ||
      wire.floorRate.value === `${query.floorRate}.000`) &&
    (query.changeKind === undefined || wire.changeKind?.code === CHANGE_CODES[query.changeKind])
  );
}

/** 한 칸의 조건만 빼고 남는 공고다. */
export function without(
  notices: readonly WorkNotice[],
  query: NoticeNarrowing,
  axis: keyof typeof AXES
): readonly WorkNotice[] {
  const rest = { ...query };
  for (const key of AXES[axis]) delete rest[key];
  return notices.filter((notice) => matches(notice, rest));
}

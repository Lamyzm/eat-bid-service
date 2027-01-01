/** @module 책임: 읽은 공고에서 사업장마다 넣은 것, 추천이 있는 것, 값이 없는 것을 센다. 날마다 나눠 세기도 한다. 접힌 칸과 사업장별 목록의 막대가 이 수에서 나온다. */
import { shortDay } from '@/app/(workspace)/work/_utils/day-text';
import type { DayGroup } from '@/app/(workspace)/work/_utils/group-notices';
import { markOf, type Mark, type NoticeOwn } from '@/app/(workspace)/work/_utils/notice-own';

/** 공고 수다. 값을 아직 읽지 못한 공고와 그사이 마감된 공고는 어디에도 들지 않는다. */
export type MarkCounts = Readonly<Record<Mark, number>>;

type OwnOf = (auctionId: string) => NoticeOwn;

const NOTHING: MarkCounts = { entered: 0, offer: 0, none: 0 };

const totalOf = ({ entered, offer, none }: MarkCounts) => entered + offer + none;

function countMarks(
  noticeIds: readonly string[],
  ownOf: OwnOf
): (businessId: string) => MarkCounts {
  const counts = new Map<string, Record<Mark, number>>();
  for (const id of noticeIds) {
    const own = ownOf(id);
    if (own.kind !== 'ready') continue;
    for (const line of own.lines) {
      if (line.businessId === null) continue;
      const firm = counts.get(line.businessId) ?? { ...NOTHING };
      firm[markOf(line)] += 1;
      counts.set(line.businessId, firm);
    }
  }
  return (businessId) => counts.get(businessId) ?? NOTHING;
}

export interface FirmTally {
  readonly businessId: string;
  readonly name: string;
  readonly counts: MarkCounts;
}

/** 지금 거름에 맞는 공고 가운데 `counted`건까지만 세었다. */
export interface CountedPart {
  readonly counted: number;
  /** 목록은 마감이 빠른 차례로 읽는다. 다음 쪽이 남았으면 센 것은 앞의 공고다. */
  readonly hasMore: boolean;
}

export interface FirmCounts {
  /** 사업장마다 세는 공고가 같아 셋을 더한 수도 같다. 막대의 길이는 모두 같고 나뉜 자리만 다르다. */
  readonly firms: readonly FirmTally[];
  /** 한 사업장이라도 넣은 공고 수다. 여러 사업장이 넣은 공고도 한 건이다. */
  readonly entered: number;
  /** 다 세었으면 null이다. 목록의 다음 쪽이 남았거나, 읽은 공고 가운데 값이 아직 안 왔거나 못 읽은 것이 있으면 다 센 것이 아니다. */
  readonly partial: CountedPart | null;
}

/** 공고는 있는데 값을 하나도 읽지 못했으면 null이다. 0건이라고 말할 수 없다. */
export function firmCounts(
  {
    noticeIds,
    ownOf,
    hasMore
  }: {
    readonly noticeIds: readonly string[];
    readonly ownOf: OwnOf;
    /** 아직 읽지 않은 공고가 남았다. */
    readonly hasMore: boolean;
  },
  businesses: readonly { readonly businessId: string; readonly shortName: string }[]
): FirmCounts | null {
  const counted = noticeIds.filter((id) => isCounted(ownOf(id))).length;
  if (counted === 0 && noticeIds.length > 0) return null;
  const countOf = countMarks(noticeIds, ownOf);
  const ids = new Set(businesses.map(({ businessId }) => businessId));
  return {
    firms: businesses.map(({ businessId, shortName }) => ({
      businessId,
      name: shortName,
      counts: countOf(businessId)
    })),
    entered: noticeIds.filter((id) => isEnteredBy(ownOf(id), ids)).length,
    partial: hasMore || counted < noticeIds.length ? { counted, hasMore } : null
  };
}

const isEnteredBy = (own: NoticeOwn, businessIds: ReadonlySet<string>) =>
  own.kind === 'ready' &&
  own.lines.some(
    (line) =>
      line.businessId !== null && businessIds.has(line.businessId) && markOf(line) === 'entered'
  );

/** 그사이 마감된 공고는 셀 것이 없다고 확인한 것이다. */
export const isCounted = ({ kind }: NoticeOwn) => kind === 'ready' || kind === 'gone';

export interface DayTally {
  readonly key: string;
  readonly name: string;
  readonly total: number;
  readonly counts: MarkCounts;
  readonly ratio: number;
}

/** 사업장 하나의 공고를 마감하는 날마다 센다. 값을 읽는 중인 날은 아직 세우지 않는다. */
export function dayTallies(
  days: readonly DayGroup[],
  today: string,
  ownOf: OwnOf,
  businessId: string
): readonly DayTally[] {
  const tallies = days
    .map(({ key, times }) => {
      const ids = times.flatMap(({ lines }) => lines.map(({ id }) => id));
      const counts = countMarks(ids, ownOf)(businessId);
      const name = key === '' ? '마감 모름' : key === today ? '오늘' : shortDay(key, today);
      return { key, name, counts, total: totalOf(counts) };
    })
    .filter(({ total }) => total > 0);
  const most = Math.max(1, ...tallies.map(({ total }) => total));
  return tallies.map((day) => ({ ...day, ratio: day.total / most }));
}

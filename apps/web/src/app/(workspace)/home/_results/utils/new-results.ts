/**
 * @module 책임: 마지막으로 확인한 뒤 새로 나온 결과를 가린다 — 기본 칸의 `새 결과 N건`, 새 결과가 있는 공고와 날, 확인했다고 저장할 시각. 확인한 시각은
 * 계정에 하나라 사업장을 좁혀 보는 동안에는 표지도 저장도 없다(좁힌 화면에서 확인하면 보지 않은 사업장의 결과까지 본 것이 된다).
 */
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import { compareInstants, instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';
import { formatCount } from '@/shared/lib/number-format';

export interface NewResults {
  readonly count: number;
  /** 확인했다고 저장할 시각이다. 응답이 준 가장 늦은 발행 시각이라, 읽은 뒤 들어온 결과는 확인한 것이 되지 않는다. */
  readonly latestPublishedAt: string;
  readonly auctionIds: ReadonlySet<string>;
  /** 새 결과가 있는 개찰 날과 그날의 새 결과 수다. */
  readonly days: ReadonlyMap<string, number>;
  /** 새 결과 공고를 모두 찾았는가다. 지난달 것은 응답이 앞의 스무 줄만 주므로, 못 찾은 공고가 있으면 날마다의 수를 말하지 않는다. */
  readonly complete: boolean;
}

/** @param seenThrough 이 화면이 이미 확인했다고 저장한 시각이다. 저장하기 전에 떠난 읽기가 늦게 와도 확인한 결과를 다시 새 결과로 세지 않는다. */
export function newResultsOf(
  { situation, thisMonth }: Pick<MyHomeV2Response, 'situation' | 'thisMonth'>,
  pickedBusinesses: readonly string[],
  seenThrough: string | null
): NewResults | null {
  if (pickedBusinesses.length > 0 || situation.kind !== 'new-results' || situation.total === 0)
    return null;
  const stale = seenThrough !== null && compareInstants(seenThrough, situation.seenThrough) > 0;
  const since = stale ? seenThrough : situation.seenThrough;
  const listed = [...situation.rows, ...(thisMonth.kind === 'rows' ? thisMonth.rows : [])];
  const dayOfAuction = new Map(
    listed.flatMap(({ auctionId, openedAt, state }) =>
      state.kind === 'opened' &&
      state.publishedAt !== null &&
      compareInstants(state.publishedAt, since) > 0
        ? [[auctionId, kstDateTextOf(instantMilliseconds(openedAt))] as const]
        : []
    )
  );
  const count = stale ? dayOfAuction.size : situation.total;
  if (count === 0) return null;
  const days = new Map<string, number>();
  for (const day of dayOfAuction.values()) days.set(day, (days.get(day) ?? 0) + 1);
  return {
    count,
    latestPublishedAt: situation.latestPublishedAt,
    auctionIds: new Set(dayOfAuction.keys()),
    days,
    complete: dayOfAuction.size >= count
  };
}

/** 하루나 한 달의 새 결과다. 수를 다 셀 수 없으면 `새 결과`라고만 한다. */
export interface NewCount {
  readonly count: number | null;
}

export function newResultsOfDay(fresh: NewResults | null, day: string): NewCount | null {
  return newCount(fresh, (each) => each === day);
}

export function newResultsOfMonth(fresh: NewResults | null, month: string): NewCount | null {
  return newCount(fresh, (each) => each.startsWith(month));
}

/** `새 결과 2건`, 수를 다 셀 수 없으면 `새 결과`다. */
export function newCountText({ count }: NewCount): string {
  return count === null ? '새 결과' : `새 결과 ${formatCount(count)}`;
}

function newCount(fresh: NewResults | null, has: (day: string) => boolean): NewCount | null {
  if (fresh === null) return null;
  const count = [...fresh.days].reduce((sum, [day, each]) => (has(day) ? sum + each : sum), 0);
  if (count === 0) return null;
  return { count: fresh.complete ? count : null };
}

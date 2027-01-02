/** @module 책임: 옆으로 밀려난 `넣을 공고`에 적을 다음 마감과, 그날의 마감 시각마다 몇 건인지를 정한다. */
import type { OpenAuctionFacets } from '@eatbid/contracts/api/v1/auctions';

import type { OpenAuction } from '@/api/auctions';
import { instantMilliseconds } from '@/shared/lib/instant-clock';
import { leftMinutesText } from '@/shared/lib/left-text';

import { kstDayOf, momentText, timeText } from '@/app/(workspace)/work/_utils/day-text';

export interface NextTime {
  readonly time: string;
  readonly count: number;
  readonly ratio: number;
}

export interface NextClose {
  /** `다음 마감까지 18분`, `다음 마감 31일 10:00` */
  readonly text: string;
  readonly times: readonly NextTime[];
}

/**
 * 공고는 마감이 빠른 차례로 온다. 다음 쪽이 남았으면 읽은 공고만 세어서는 그날의 수를 다 모른다. 서버가 센 날이 그날이면 시간마다의 수를 쓰고, 아니면 다음 쪽에도
 * 있을 수 있는 마지막 시각만 빼고 센다.
 *
 * @param now 분마다 바뀌는 서버 시각이다.
 * @param hours 서버가 센 그날의 시간마다의 수다. 시각까지 골라 목록과 맞지 않으면 null이다.
 */
export function presentNext(
  notices: readonly Pick<OpenAuction, 'closesAt'>[],
  {
    today,
    now,
    hasMore,
    hours
  }: {
    readonly today: string;
    readonly now: number;
    readonly hasMore: boolean;
    readonly hours: OpenAuctionFacets['closingHours'] | null;
  }
): NextClose | null {
  const closes = notices
    .flatMap(({ closesAt }) => (closesAt === null ? [] : [closesAt]))
    .filter((closesAt) => instantMilliseconds(closesAt) > now);
  const [next] = closes;
  if (next === undefined) return null;
  const day = kstDayOf(next);
  const counts =
    hasMore && hours?.day === day ? hourCounts(hours.counts) : timeCounts(closes, { day, hasMore });
  const most = Math.max(1, ...counts.values());
  return {
    text:
      day === today
        ? `다음 마감까지 ${leftMinutesText(instantMilliseconds(next) - now)}`
        : `다음 마감 ${momentText(next, today)}`,
    times: [...counts].map(([time, count]) => ({ time, count, ratio: count / most }))
  };
}

function hourCounts(counts: readonly number[]): ReadonlyMap<string, number> {
  return new Map(
    counts.flatMap((count, hour): [string, number][] => (count === 0 ? [] : [[`${hour}시`, count]]))
  );
}

function timeCounts(
  closes: readonly string[],
  { day, hasMore }: { readonly day: string; readonly hasMore: boolean }
): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const closesAt of closes) {
    if (kstDayOf(closesAt) !== day) break;
    counts.set(timeText(closesAt), (counts.get(timeText(closesAt)) ?? 0) + 1);
  }
  const last = closes.at(-1);
  if (hasMore && last !== undefined && kstDayOf(last) === day) counts.delete(timeText(last));
  return counts;
}

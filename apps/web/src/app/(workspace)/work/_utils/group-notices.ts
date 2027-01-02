/** @module 책임: 목록의 공고를 마감일로 묶고 그 안에서 마감 시각으로 다시 묶는다. 묶음 머리의 이름과 수도 정한다. */
import type { OpenAuction } from '@/api/auctions';

import { dayName } from '@/app/(workspace)/work/_utils/day-text';
import { presentNotice, type NoticeLine } from '@/app/(workspace)/work/_utils/present-notices';

export interface TimeGroup {
  readonly key: string;
  /** `10:00` */
  readonly time: string;
  /** 오늘 마감하는 시각이다. 남은 시간을 함께 센다. 다른 날과 시각을 모르는 묶음은 null이다. */
  readonly closesAt: string | null;
  readonly lines: readonly NoticeLine[];
}

export interface DayGroup {
  readonly key: string;
  readonly title: string;
  readonly count: number | null;
  readonly times: readonly TimeGroup[];
}

function byKey<Item>(
  items: readonly Item[],
  keyOf: (item: Item) => string
): readonly (readonly [string, readonly Item[]])[] {
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [item]);
    else group.push(item);
  }
  return [...groups];
}

/**
 * 건수는 읽은 줄이 아니라 서버가 센 그날의 수다 — 100건씩 이어 읽어 줄 수는 스크롤에 따라 달라진다. 서버 수를 모르면(날짜 막대는 62일까지만 온다) 적지
 * 않는다.
 */
export function groupNotices(
  notices: readonly OpenAuction[],
  today: string,
  countOn: (day: string) => number | null
): readonly DayGroup[] {
  const closes = new Map(
    notices.map(({ auctionAttemptId, closesAt }) => [auctionAttemptId, closesAt])
  );
  return byKey(notices.map(presentNotice), ({ day }) => day ?? '').map(([day, lines]) => ({
    key: day,
    title: day === '' ? '마감 시각 모름' : `${dayName(day, today)} 마감`,
    count: day === '' ? null : countOn(day),
    times: byKey(lines, ({ time }) => time).map(([time, ofTime]) => ({
      key: `${day} ${time}`,
      time,
      closesAt:
        day === today && ofTime[0] !== undefined ? (closes.get(ofTime[0].id) ?? null) : null,
      lines: ofTime
    }))
  }));
}

/** 앞에서부터 공고 `limit`건까지만 남긴다. 날 줄의 수는 그리지 않은 공고까지 센 수다. */
export function firstNotices(days: readonly DayGroup[], limit: number): readonly DayGroup[] {
  let left = limit;
  return days.flatMap((day) => {
    const times = day.times.flatMap((time) => {
      const lines = time.lines.slice(0, left);
      left -= lines.length;
      return lines.length === 0 ? [] : [{ ...time, lines }];
    });
    return times.length === 0 ? [] : [{ ...day, times }];
  });
}

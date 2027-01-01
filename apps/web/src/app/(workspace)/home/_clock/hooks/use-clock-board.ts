/**
 * @module 책임: 오늘과 다음 마감일의 읽기를 이어 시계 칸이 고를 상태 하나로 만든다. 다음 마감일은 오늘이 끝날 무렵에만 읽고, 새 답이 한 벌로 다 모일 때까지 앞 답을 보인다.
 */
'use client';

import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';
import { useMemo } from 'react';

import { useServerNow } from '@/shared/lib/use-server-now';

import { usePickedBusinesses } from '@/app/(workspace)/home/_hooks/use-picked-businesses';
import { useUnread } from '@/app/(workspace)/home/_hooks/use-unread';
import type { IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import { lastCollected } from '@/app/(workspace)/home/_utils/last-collected';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import { homeBuilt } from '@/app/(workspace)/home/_utils/refresh-mark';
import { clockBoard, type ClockBoard } from '../utils/clock-board';
import { takesOver, type ClockReads } from '../utils/clock-reads';
import { countDay, countToday, nextDayNeed, type DayReads } from '../utils/day-count';
import type { UnreadLanes } from '../utils/day-lines';
import { useDayFilter } from './use-day-filter';
import { useDay } from './use-day-read';
import { useKept } from './use-kept';

function useUnreadLanes(reads: ClockReads | null): UnreadLanes {
  const { lanes, counted } = useUnread(
    reads === null ? null : homeBuilt(reads.home),
    reads?.today.ahead.built ?? null,
    reads?.today.listed?.built ?? null
  );
  const sinceOf = (lane: IntakeLane) => lastCollected(counted.marks, [lane])[0] ?? null;
  return Object.fromEntries(lanes.map((lane) => [lane, sinceOf(lane)]));
}

const todayOf = (home: MyHomeV2Response, { ahead, listed }: DayReads, now: number) =>
  listed === null ? null : countToday(home, ahead.summary, listed, now);

/** @param isHomeCurrent 홈의 답이 지금 고른 사업장의 것인가다. */
export function useClockBoard(
  home: MyHomeV2Response,
  isHomeCurrent: boolean
): ReadState<ClockBoard> {
  const { picked } = usePickedBusinesses();
  const now = useServerNow(home.basis.asOf, 'minute');
  const filter = useDayFilter(home.today);
  const filterOf = filter.kind === 'ready' ? filter.value : null;

  const todayRead = useDay(filterOf, home.today, true);
  const today = todayRead.kind === 'ready' ? todayRead.value : null;
  const count = today === null ? null : todayOf(home, today, now);
  const need = count === null ? null : nextDayNeed(count, now);
  const nextDay = need === null ? null : (today?.ahead.nextDay ?? null);
  const nextRead = useDay(filterOf, nextDay, need?.reads === 'notices');
  const next = nextRead.kind === 'ready' ? nextRead.value : null;
  const waitsNext = nextDay !== null && need?.isShown === true;

  const isWhole = isHomeCurrent && (next !== null || !waitsNext);
  const reads = useKept(
    useMemo(
      (): ClockReads | null => (today === null || !isWhole ? null : { home, picked, today, next }),
      [home, picked, today, next, isWhole]
    ),
    takesOver
  );
  const unread = useUnreadLanes(reads);

  const failed = [filter, todayRead, ...(waitsNext ? [nextRead] : [])].filter(
    (read) => read.kind === 'failed'
  );
  if (failed.length > 0)
    return { kind: 'failed', retry: () => failed.forEach(({ retry }) => retry()) };
  const shown = reads === null ? null : todayOf(reads.home, reads.today, now);
  if (reads === null || shown === null) return { kind: 'pending' };
  return {
    kind: 'ready',
    refreshing: reads.picked !== picked,
    value: clockBoard({
      home: reads.home,
      picked: reads.picked,
      now,
      unread,
      today: shown,
      nextDay:
        reads.next === null
          ? null
          : {
              summary: reads.next.ahead.summary,
              count:
                reads.next.listed === null
                  ? null
                  : countDay(reads.home, reads.next.ahead.summary, reads.next.listed, now)
            }
    })
  };
}

/**
 * @module 책임: 오늘 개찰하는 내 공고에서 이미 나온 결과와 아직 남은 개찰 시각을 고른다. 어제 마감해 오늘 개찰하는 공고도 오늘의 결과라, 마감 시각으로 묶는 시각 줄과
 * 따로 센다.
 */
import type { MyHomeRowWire } from '@eatbid/contracts/api/v2/me';

import { compareInstants, instantMilliseconds } from '@/shared/lib/instant-clock';

import {
  openedNoticesOfHome,
  waitingNoticesOfHome,
  type NoticeResult
} from '@/app/(workspace)/home/_utils/notices';

export interface DayOpenings {
  /** 개찰한 공고마다의 결과다. 명단이 아직 없으면 `roster-pending`이다. */
  readonly results: readonly NoticeResult[];
  /** 아직 개찰하지 않은 공고마다의 개찰 시각이다. 이른 것부터다. */
  readonly waiting: readonly string[];
}

export function dayOpenings(rows: readonly MyHomeRowWire[], now: number): DayOpenings {
  const instants = waitingNoticesOfHome(rows).map(({ openedAt }) => openedAt);
  const waiting = instants.filter((instant) => instantMilliseconds(instant) > now);
  return {
    results: [
      ...openedNoticesOfHome(rows).map(({ result }) => result),
      ...Array<NoticeResult>(instants.length - waiting.length).fill('roster-pending')
    ],
    waiting: waiting.toSorted(compareInstants)
  };
}

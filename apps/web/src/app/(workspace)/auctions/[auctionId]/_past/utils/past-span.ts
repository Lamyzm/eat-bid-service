/** @module 책임: 펼친 지난 낙찰에서 세운 공고의 건수와 기간을 부르는 말을 정한다. 오늘까지 이어질 때만 `최근`이라고 부른다. */
import { reachesNow } from '@/app/(workspace)/auctions/[auctionId]/_utils/rounds-window';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { formatCount } from '@/shared/lib/number-format';

import { RECENT_COUNT, roundsAround } from './past-view';

export interface PastSpan {
  /** 자리만큼만 세울 때의 이름이다. */
  readonly few: string;
  /** 고를 수 있는 공고 전체의 기간이다. */
  readonly period: string;
}

export function pastSpan(
  awarded: readonly Round[],
  openedAt: string | null,
  asOf: string
): PastSpan {
  const current = reachesNow(openedAt, asOf);
  const toLast = current && roundsAround(awarded, openedAt, RECENT_COUNT).at(-1) === awarded.at(-1);
  return {
    few: `${toLast ? '최근' : '이 무렵'} ${formatCount(RECENT_COUNT)}`,
    period: current ? '이 학교 최근 2년 낙찰' : '이 공고 무렵 2년 낙찰'
  };
}

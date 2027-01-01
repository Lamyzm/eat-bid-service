/** @module 책임: 사업장별 추천에서 건수를 적는 글을 정한다. 아직 다 읽지 못해 셀 수 없는 수는 적지 않고, 읽은 데까지만 센 수는 어디까지 세었는지 함께 적는다. */
import { formatCount } from '@/shared/lib/number-format';

import type { CountedPart } from './present-firms';

export interface FirmNoteCounts {
  /** 지금 거름에 맞는 공고 전체의 수다. */
  readonly total: number;
  /** 오늘 마감하는 수다. 오늘 마감하는 공고가 없거나 수를 모르면 null이다. */
  readonly today: number | null;
  /** 이 사업장이 넣은 수다. 공고나 값을 다 읽지 못했으면 null이다. */
  readonly entered: number | null;
}

export function firmNote({ total, today, entered }: FirmNoteCounts): string {
  return [
    `마감 전 ${formatCount(total)}`,
    today === null ? null : `오늘 마감 ${formatCount(today)}`,
    entered === null ? null : `넣음 ${formatCount(entered)}`
  ]
    .filter((part) => part !== null)
    .join(', ');
}

/** 사업장마다의 수를 어디까지 세었는지 적는다. */
export const countedNote = ({ counted, hasMore }: CountedPart): string =>
  `${hasMore ? '마감이 빠른' : '불러온'} ${formatCount(counted)} 기준`;

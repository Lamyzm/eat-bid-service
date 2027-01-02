/** @module 책임: 고른 날(고르지 않았으면 오늘)의 마감 시각을 가로 막대로 옮긴다. 마감하는 공고가 없는 시각은 줄을 차지하지 않는다. */
import type { OpenAuctionFacets } from '@eatbid/contracts/api/v1/auctions';

export interface DueHour {
  readonly hour: number;
  readonly count: number;
  /** 가장 많은 시각을 1로 본 길이다. */
  readonly ratio: number;
  readonly picked: boolean;
}

/** 고른 시각은 다른 거름 때문에 0건이 되어도 남는다. 사라지면 여기서 풀 수 없다. */
export function dueHours(
  { counts }: OpenAuctionFacets['closingHours'],
  pickedHour: number | null
): readonly DueHour[] {
  const most = Math.max(1, ...counts);
  return counts
    .map((count, hour) => ({ hour, count, ratio: count / most, picked: hour === pickedHour }))
    .filter(({ count, picked }) => count > 0 || picked);
}

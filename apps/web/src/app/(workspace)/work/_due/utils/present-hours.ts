/** @module 책임: 고른 날(고르지 않았으면 오늘)의 0시부터 23시까지 마감 건수를 막대로 옮긴다. */
import type { OpenAuctionFacets } from '@eatbid/contracts/api/v1/auctions';

export interface DueHour {
  readonly hour: number;
  readonly count: number;
  /** 가장 많은 시각을 1로 본 높이다. */
  readonly ratio: number;
}

export function dueHours({ counts }: OpenAuctionFacets['closingHours']): readonly DueHour[] {
  const most = Math.max(1, ...counts);
  return counts.map((count, hour) => ({ hour, count, ratio: count / most }));
}

/** @module 책임: 재공고의 개찰 시각을 날짜(`12월 31일`)와 요일과 시각(`목요일 10:00 개찰`)으로 나눈다. 시각을 모르면 둘 다 비운다. */
import {
  clockText,
  monthDayText,
  weekdayText
} from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';

export interface Rebid {
  readonly auctionId: string;
  readonly day: string | null;
  readonly time: string | null;
  /** 개찰 시각을 아직 읽고 있다. */
  readonly waiting: boolean;
}

export function rebidOf(auctionId: string, openedAt: string | null, waiting: boolean): Rebid {
  return {
    auctionId,
    day: openedAt === null ? null : monthDayText(openedAt),
    time: openedAt === null ? null : `${weekdayText(openedAt)} ${clockText(openedAt)} 개찰`,
    waiting
  };
}

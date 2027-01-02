/** @module 책임: `이 학교 최다 낙찰` 칸의 주소 이름, 제목, 색을 정한다. 펼치면 업체 하나하나의 기록을 본다. */
import type { SchoolBidder } from '@/app/(workspace)/auctions/[auctionId]/_utils/bidders';

export const FIRMS_TILE = {
  id: 'firms',
  title: '이 학교 최다 낙찰',
  fullTitle: '업체별 기록',
  tone: 'amber',
  wideSheet: true
} as const;

/** 가장 많은 횟수가 한 번이면 `최다`라고 부를 업체가 없다(#1706). 낙찰이 없는 학교는 해당하지 않는다. */
export function isEachOnce(firms: readonly SchoolBidder[]): boolean {
  return Math.max(0, ...firms.map(({ wins }) => wins)) === 1;
}

export function firmsTitleOf(firms: readonly SchoolBidder[]): string {
  return isEachOnce(firms) ? '이 학교 낙찰 업체' : FIRMS_TILE.title;
}

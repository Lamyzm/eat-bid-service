/** @module 책임: 이 학교의 같은 품목 최근 공고에서 참여 업체 수의 가운데 값과 범위를 센다. 지난 공고가 없으면 예상하지 않는다. */
import { medianOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/decimal';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

const RECENT = 8;

export interface CrowdGuess {
  readonly middle: number;
  readonly least: number;
  readonly most: number;
  readonly notices: number;
}

export function crowdGuess(rounds: readonly Round[]): CrowdGuess | null {
  // 명단을 못 본 공고는 0곳으로 온다. 0곳이 참여한 것이 아니라 모르는 것이라 세지 않는다.
  const counts = rounds
    .map(({ bidderCount }) => bidderCount)
    .filter((count) => count > 0)
    .slice(-RECENT);
  const middle = medianOf(counts.map(String));
  if (middle === null) return null;
  return {
    middle: Math.round(Number(middle)),
    least: Math.min(...counts),
    most: Math.max(...counts),
    notices: counts.length
  };
}

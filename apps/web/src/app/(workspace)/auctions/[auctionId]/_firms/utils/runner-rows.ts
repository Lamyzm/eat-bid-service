/** @module 책임: 접힌 최다 낙찰 칸에서 1위 아래에 세울 업체를 낙찰 횟수 차례로 고른다. 내 사업장이 줄 수를 넘으면 마지막 줄에 세운다. */
import type { SchoolBidder } from '@/app/(workspace)/auctions/[auctionId]/_utils/bidders';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';

/** 가장 높은 칸에 서는 줄 수다. */
const MOST = 7;

export interface RunnerRow extends SchoolBidder {
  /** 낙찰 횟수의 차례다. 사이의 줄을 건너뛰어도 그대로다. */
  readonly rank: number;
  readonly mine: boolean;
  /** 내 사업장 가운데 가장 앞선 줄이다. 낮은 칸에서 줄이 가려질 때 마지막 보이는 줄 대신 선다(`firm-lines.css`). */
  readonly kept: boolean;
}

export function runnerRows(
  winners: readonly SchoolBidder[],
  businesses: readonly OwnBusiness[]
): readonly RunnerRow[] {
  const own = new Set(businesses.map(({ supplierPartyId }) => supplierPartyId));
  const first = winners.findIndex(({ party }, index) => index > 0 && own.has(party));
  const rows = winners
    .map((firm, index) => ({
      ...firm,
      rank: index + 1,
      mine: own.has(firm.party),
      kept: index === first
    }))
    .slice(1);
  const kept = rows[first - 1];
  return kept === undefined || first <= MOST
    ? rows.slice(0, MOST)
    : [...rows.slice(0, MOST - 1), kept];
}

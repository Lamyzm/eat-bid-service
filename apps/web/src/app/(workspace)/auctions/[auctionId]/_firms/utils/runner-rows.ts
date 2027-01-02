/** @module 책임: 접힌 최다 낙찰 칸의 줄에 세울 업체를 낙찰 횟수 차례로 고른다. 내 사업장이 줄 수를 넘으면 마지막 줄에 세운다. */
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

/** `from`은 줄에 세우기 시작하는 자리다. 1위를 따로 크게 세우면 1, 모두 줄로 세우면 0이다. */
export function runnerRows(
  winners: readonly SchoolBidder[],
  businesses: readonly OwnBusiness[],
  from: 0 | 1 = 1
): readonly RunnerRow[] {
  const own = new Set(businesses.map(({ supplierPartyId }) => supplierPartyId));
  const first = winners.findIndex(({ party }, index) => index >= from && own.has(party));
  const rows = winners
    .map((firm, index) => ({
      ...firm,
      rank: index + 1,
      mine: own.has(firm.party),
      kept: index === first
    }))
    .slice(from);
  const kept = rows[first - from];
  return kept === undefined || first - from < MOST
    ? rows.slice(0, MOST)
    : [...rows.slice(0, MOST - 1), kept];
}

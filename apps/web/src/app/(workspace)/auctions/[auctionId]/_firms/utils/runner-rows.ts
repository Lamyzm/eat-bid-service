/** @module 책임: 접힌 최다 낙찰 칸에서 1위 아래에 세울 업체의 차례를 정한다. 좁은 칸은 세 줄만 보이므로 내 사업장이 그 아래면 셋째 줄로 올린다. */
import type { SchoolBidder } from '@/app/(workspace)/auctions/[auctionId]/_utils/bidders';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';

/** 가장 높은 칸에 서는 줄 수다. */
const MOST = 7;
/** 1366 화면에서 보이는 마지막 줄의 차례다. */
const LAST_SEEN = 2;

export interface RunnerRow extends SchoolBidder {
  /** 낙찰 횟수의 차례다. 줄을 올려도 그대로다. */
  readonly rank: number;
  readonly mine: boolean;
}

export function runnerRows(
  winners: readonly SchoolBidder[],
  businesses: readonly OwnBusiness[]
): readonly RunnerRow[] {
  const own = new Set(businesses.map(({ supplierPartyId }) => supplierPartyId));
  const rows = winners
    .map((firm, index) => ({ ...firm, rank: index + 1, mine: own.has(firm.party) }))
    .slice(1);
  const found = rows.findIndex(({ mine }) => mine);
  const lifted = rows[found];
  if (found <= LAST_SEEN || lifted === undefined) return rows.slice(0, MOST);
  return [
    ...rows.slice(0, LAST_SEEN),
    lifted,
    ...rows.slice(LAST_SEEN, found),
    ...rows.slice(found + 1)
  ].slice(0, MOST);
}

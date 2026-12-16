/**
 * @module 책임: 기관별 장부 줄(공고 × 사업장)을 공고 하나로 모은다. 학교 화면의 그림·산점도·표·내 성적이 같은 공고 묶음에서 세게 해
 * 칸마다 공고 수가 어긋나지 않게 한다.
 */
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';

import { epochMilliseconds } from './kst-time';

/** 공고 하나다. 공고 사실(하한선·낙찰·참여 수)은 어느 사업장 줄로 읽어도 같으므로 첫 줄을 쓴다. */
export interface SchoolAuction {
  readonly auctionId: string;
  readonly at: number;
  readonly row: AuctionLedgerRowWire;
  /** 사업장 id → 그 사업장의 줄이다. */
  readonly byBusiness: ReadonlyMap<string, AuctionLedgerRowWire>;
}

/** 최근 개찰이 위다. 같은 시각이면 공고 id 순서로 닫는다. */
export function gatherAuctions(rows: readonly AuctionLedgerRowWire[]): readonly SchoolAuction[] {
  const gathered = new Map<
    string,
    { row: AuctionLedgerRowWire; byBusiness: Map<string, AuctionLedgerRowWire> }
  >();
  for (const row of rows) {
    const entry = gathered.get(row.auctionId) ?? { row, byBusiness: new Map() };
    entry.byBusiness.set(row.businessId, row);
    gathered.set(row.auctionId, entry);
  }
  return [...gathered.values()]
    .map(({ row, byBusiness }) => ({
      auctionId: row.auctionId,
      at: epochMilliseconds(row.openedAt),
      row,
      byBusiness
    }))
    .toSorted((left, right) => right.at - left.at || left.auctionId.localeCompare(right.auctionId));
}

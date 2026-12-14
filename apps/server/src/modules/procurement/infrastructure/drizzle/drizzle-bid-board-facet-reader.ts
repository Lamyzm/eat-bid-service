/** @module 책임: 넣을 공고 조건 건수 port를 축마다 센 한 문장과 그 (축, 칸, 수) 행의 매핑으로 구현한다. */
import { AUCTION_ITEM_ATOMS, type AuctionItemAtom } from "@eatbid/contracts";

import type { BidBoardFacetCounts, BidBoardFacetQuery, BidBoardFacetReader } from "../../application/bid-board-facet-reader";
import type { BidBoardDue } from "../../application/bid-board-scope";
import { bidBoardFacetQuery } from "./bid-board-facet-queries";
import type { AuctionReadDatabase } from "./drizzle-auction-reader";
import { bigintValue } from "./postgres-row-values";

type FacetRow = Readonly<{ axis: string; key: string | null; count: number }>;

const DUES: readonly string[] = ["today", "3d", "7d", "30d"] satisfies readonly BidBoardDue[];

export class DrizzleBidBoardFacetReader implements BidBoardFacetReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  async count(query: BidBoardFacetQuery): Promise<BidBoardFacetCounts> {
    const result = await this.database.execute(bidBoardFacetQuery(query));
    const rows = Array.isArray(result) ? result as FacetRow[] : [];
    const total = rows.find((row) => row.axis === "total");
    // 집계 조회는 total 행이 없을 수 없다. 없으면 조회가 바뀐 것이라 0으로 위장하지 않고 드러낸다.
    if (total === undefined) throw new Error("Bid board facet query returned no total row");
    const byBusiness = new Map<bigint, number>();
    const byArea = new Map<bigint, number>();
    const byItem = new Map<AuctionItemAtom, number>();
    const byDue = new Map<BidBoardDue, number>();
    for (const row of rows) {
      if (row.key === null) continue;
      if (row.axis === "business") byBusiness.set(bigintValue(row.key), row.count);
      if (row.axis === "area") byArea.set(bigintValue(row.key), row.count);
      if (row.axis === "item" && isItemAtom(row.key)) byItem.set(row.key, row.count);
      if (row.axis === "due" && isDue(row.key)) byDue.set(row.key, row.count);
    }
    return {
      // 활성 build가 없으면 열린 공고가 없어 모든 수가 0이다. 그것은 오류가 아니라 파생물이 아직 없는 상태다(ADR 0011).
      openAuctionBuildId: total.key === null ? null : bigintValue(total.key),
      total: total.count,
      byBusiness,
      byArea,
      byItem,
      byDue,
    };
  }
}

function isItemAtom(value: string): value is AuctionItemAtom {
  return (AUCTION_ITEM_ATOMS as readonly string[]).includes(value);
}

function isDue(value: string): value is BidBoardDue {
  return DUES.includes(value);
}

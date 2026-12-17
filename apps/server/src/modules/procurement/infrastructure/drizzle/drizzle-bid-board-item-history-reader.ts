/**
 * @module 책임: 넣을 공고 첫 품목 판정의 재료(활성 열린 공고 build의 공고마다 품목 원자, 업체마다 창 안 투찰 공고의 품목 원자)를 두 SQL로
 * 읽어 구현한다.
 *
 * 품목은 라벨 문자열이 아니라 `eatbid:auction-item` 원자 code value id로 비교한다(AGENTS 2). 열린 공고는 mart 다리표, 지난 투찰은 그 투찰이 달린
 * 개정본의 `role = 'item'` 연결이다 — 둘 다 dataplane `read_item_label` 한 규칙이 만든 원자라 같은 체계다.
 */
import { sql, type SQL } from "drizzle-orm";

import type { BidBoardItemHistory, BidBoardItemHistoryQuery, BidBoardItemHistoryReader } from "../../application/bid-board-item-history-reader";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import type { AuctionReadDatabase } from "./drizzle-auction-reader";
import { activeMartBuildId } from "./drizzle-mart-build-reader";
import { itemAtomCte, OPEN_AUCTION_SNAPSHOT } from "./open-auction-queries";
import { bigintValue } from "./postgres-row-values";

type PairRow = Readonly<{ owner_id: string | bigint; item_code_value_id: string | bigint }>;

export function auctionItemsQuery(auctionAttemptIds: readonly bigint[]): SQL {
  return sql`
    select distinct snapshot.auction_attempt_id as owner_id, bridge.item_code_value_id
      from mart.open_auction_snapshot snapshot
      join mart.open_auction_snapshot_item bridge on bridge.open_auction_snapshot_id = snapshot.open_auction_snapshot_id
     where snapshot.build_id = ${activeMartBuildId(OPEN_AUCTION_SNAPSHOT)}
       and snapshot.auction_attempt_id = any(${bigintArrayLiteral(auctionAttemptIds)}::bigint[])
  `;
}

/**
 * 업체마다 창 안 투찰에 붙은 품목 원자다. 결과는 (업체, 원자) 쌍 후보에 대한 semi-join이라 업체 수 × 원자 여덟을 넘지 않는다 — 투찰을 펴서
 * 바로 `distinct`하면 계획기가 결과를 수만 줄로 추정한다(2026-12-14 운영 실측 추정 83,000행, 실제 52행). 쌍마다 `exists`로 물으면 품목
 * 연결이 없는 투찰(품목 코드 빈 달)을 원자마다 다시 읽어 더 느렸다. 투찰은 (업체, 개찰 시각) 색인으로 한 번만 읽는다 — 시장 회차
 * 읽기(`ownMarketRevisions`)와 같은 자리다.
 */
export function supplierItemsQuery(query: BidBoardItemHistoryQuery): SQL {
  const suppliers = sql`${bigintArrayLiteral(query.supplierPartyIds)}::bigint[]`;
  return sql`
    with ${itemAtomCte()}
    select supplier.supplier_party_id as owner_id, item_atom.code_value_id as item_code_value_id
      from unnest(${suppliers}) as supplier(supplier_party_id)
      cross join item_atom
     where (supplier.supplier_party_id, item_atom.code_value_id) in (
       select bid.supplier_party_id, link.code_value_id
         from core.bid_submission bid
         join core.auction_revision_code_value link
           on link.auction_revision_id = bid.auction_revision_id
          and link.role = 'item'
        where bid.supplier_party_id = any(${suppliers})
          and bid.opened_at >= ${query.openedFrom.toString()}::timestamptz
          and bid.opened_at < ${query.openedBefore.toString()}::timestamptz
     )
  `;
}

function grouped(rows: readonly PairRow[]): Map<bigint, Set<bigint>> {
  const map = new Map<bigint, Set<bigint>>();
  for (const row of rows) {
    const owner = bigintValue(row.owner_id);
    const items = map.get(owner) ?? new Set<bigint>();
    items.add(bigintValue(row.item_code_value_id));
    map.set(owner, items);
  }
  return map;
}

export class DrizzleBidBoardItemHistoryReader implements BidBoardItemHistoryReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  async read(query: BidBoardItemHistoryQuery): Promise<BidBoardItemHistory> {
    const [auctions, suppliers] = await Promise.all([
      this.database.execute(auctionItemsQuery(query.auctionAttemptIds)),
      this.database.execute(supplierItemsQuery(query)),
    ]);
    return {
      auctionItems: grouped(Array.isArray(auctions) ? auctions as PairRow[] : []),
      supplierItems: grouped(Array.isArray(suppliers) ? suppliers as PairRow[] : []),
    };
  }
}

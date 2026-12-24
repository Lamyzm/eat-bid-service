/** @module 책임: 공고 하나의 품목 읽기 port를 활성 스냅샷 줄이나 활성 회차 요약 줄이 든 build와 그 읽기 표를 보는 한 문장으로 구현한다(ADR 0138). */
import { sql } from "drizzle-orm";

import type { AuctionReadDatabase } from "../../../infrastructure/drizzle/drizzle-auction-reader";
import { activeMartBuildId, ORG_ROUND_SUMMARY } from "../../../infrastructure/drizzle/drizzle-mart-build-reader";
import { OPEN_AUCTION_SNAPSHOT } from "../../../infrastructure/drizzle/open-auction-queries";
import type { ItemReadingRecord } from "../../../shared/item-reading/application/item-reading-record";
import {
  itemReadingJson,
  itemReadingRecord,
  readItemsJson,
  type ItemReadingJson,
} from "../../../shared/item-reading/infrastructure/drizzle/item-reading-sql";
import type { AuctionItemReadingReader } from "../../application/auction-item-reading-reader";

export class DrizzleAuctionItemReadingReader implements AuctionItemReadingReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  /**
   * 스냅샷 줄이 있으면 그 줄의 읽기만 답한다 — 목록과 상세가 같은 build의 같은 줄을 말하게 하려는 것이다. 회차 요약은 스냅샷 줄이 없을 때만 본다. 두 build는
   * 만드는 시각이 달라, 섞으면 목록에 없는 품목이 상세에 나타날 수 있다.
   *
   * 줄이 든 build를 먼저 찾는다(`located`). 읽어 낸 품목이 없는 공고도 그 build가 글을 읽었는지 답해야 하고, 두 build 어디에도 없으면 행이 없어 `not-read`다.
   */
  async findItemReading(auctionAttemptId: bigint): Promise<ItemReadingRecord> {
    const result = await this.database.execute(sql`
      with snapshot_row as (
        select snapshot.build_id, snapshot.open_auction_snapshot_id
          from mart.open_auction_snapshot snapshot
         where snapshot.build_id = ${activeMartBuildId(OPEN_AUCTION_SNAPSHOT)}
           and snapshot.auction_attempt_id = ${auctionAttemptId}::bigint
         order by snapshot.observed_at desc
         limit 1
      ),
      located as (
        select snapshot_row.build_id from snapshot_row
        union all
        select summary.build_id
          from mart.org_round_summary summary
         where summary.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
           and summary.auction_attempt_id = ${auctionAttemptId}::bigint
           and not exists (select 1 from snapshot_row)
      ),
      reading as (
        select picked.source, picked.certainty, picked.word, picked.item_code_value_id
          from mart.open_auction_snapshot_item_reading picked
         where picked.open_auction_snapshot_id = (select snapshot_row.open_auction_snapshot_id from snapshot_row)
        union all
        select picked.source, picked.certainty, picked.word, picked.item_code_value_id
          from mart.org_round_summary_item_reading picked
         where picked.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
           and picked.auction_attempt_id = ${auctionAttemptId}::bigint
           and not exists (select 1 from snapshot_row)
      )
      select ${itemReadingJson(sql`located.build_id`, sql`(
        select ${readItemsJson()}
          from reading
          join core.code_value item on item.code_value_id = reading.item_code_value_id
        having count(*) > 0)`)} as value
        from located`);
    const row = (Array.isArray(result) ? result[0] : undefined) as { readonly value: ItemReadingJson } | undefined;
    return itemReadingRecord(row?.value ?? null);
  }
}

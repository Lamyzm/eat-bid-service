/**
 * @module 책임: 최근 넣은 지역 port를 업체 회차 mart(`mart.firm_round_entry`)의 업체·개찰 시각 PK 범위와 참가제한지역 회차 mart
 * (`mart.eligibility_round`)의 회차 PK로 세는 SQL과, 두 build의 계보 읽기로 구현한다(#1246).
 *
 * 업체 상세의 "주로 낸 지역"(`firmMainAreasQuery`)과 같은 길이다. core 투찰 표에서 출발해 공고마다 최신 개정본을 고르고 지역 줄을 펴면 업체 10곳·
 * 석 달에 운영 통계로 48만 행을 읽는다고 추정됐다(목록 등급 상한 10만, #1246 read-plan). mart 두 표는 그 해석을 build마다 한 번 해 두었으므로
 * PK 범위 하나와 PK 조회만 남는다. 그래서 수는 활성 build가 본 명단까지이고, 그 build 뒤에 개찰한 공고는 다음 build에 든다.
 */
import { sql, type SQL } from "drizzle-orm";

import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";
import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import type { AuctionReadDatabase } from "../../../infrastructure/drizzle/drizzle-auction-reader";
import { rowsOf } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { ELIGIBILITY_ROUND } from "../../../infrastructure/drizzle/drizzle-award-points-reader";
import { activeMartBuildId, readActiveMartBuildLineage } from "../../../infrastructure/drizzle/drizzle-mart-build-reader";
import { eligibilityAreaCodeCte } from "../../../infrastructure/drizzle/eligibility-area-sql";
import { FIRM_ROUND_ENTRY_MART } from "../../../shared/firm-round/infrastructure/drizzle/firm-round-source-reader";
import { bigintValue, observedLabel } from "../../../infrastructure/drizzle/postgres-row-values";
import type { RecentBidAreaReader, RecentBidAreasRecord } from "../../application/recent-bid-area-reader";

type AreaRow = Readonly<{ code_value_id: string | bigint; code: string; scheme: string; label: string | null; count: number }>;

/** 공고 하나가 지역 여럿에 열렸으면 지역마다 1이다. 회차 mart의 PK가 (build, 공고, 지역)이라 지역마다 `count(*)`가 서로 다른 공고 수다. */
export function recentBidAreasQuery(input: Parameters<RecentBidAreaReader["countAreas"]>[1]): SQL {
  return sql`
    with ${eligibilityAreaCodeCte()},
    own as materialized (
      select distinct entry.auction_attempt_id
        from mart.firm_round_entry entry
       where entry.build_id = ${activeMartBuildId(FIRM_ROUND_ENTRY_MART)}
         and entry.supplier_party_id = any(${bigintArrayLiteral(input.supplierPartyIds)}::bigint[])
         and entry.opened_at >= ${input.openedFrom.toString()}::timestamptz
         and entry.opened_at < ${input.openedBefore.toString()}::timestamptz
    ), area_count as (
      select round_row.eligibility_area_code_value_id as code_value_id, count(*)::int as count
        from own
        join mart.eligibility_round round_row
          on round_row.build_id = ${activeMartBuildId(ELIGIBILITY_ROUND)}
         and round_row.auction_attempt_id = own.auction_attempt_id
       group by round_row.eligibility_area_code_value_id
    )
    select code.code_value_id::text, code.code, code.scheme, code.label, area_count.count
      from area_count
      join eligibility_area_code code on code.code_value_id = area_count.code_value_id
     order by area_count.count desc, code.code
     limit ${input.limit}`;
}

export class DrizzleRecentBidAreaReader implements RecentBidAreaReader {
  async countAreas(snapshot: TransactionHandle, input: Parameters<RecentBidAreaReader["countAreas"]>[1]): Promise<RecentBidAreasRecord> {
    // 계보는 수와 같은 스냅샷에서 읽는다 — 그 사이 build가 바뀌면 다른 build의 수에 이 계보를 붙이게 된다.
    const database = transactionDatabase(snapshot) as AuctionReadDatabase;
    const [firmRoundLineage, eligibilityRoundLineage] = [
      await readActiveMartBuildLineage(database, FIRM_ROUND_ENTRY_MART),
      await readActiveMartBuildLineage(database, ELIGIBILITY_ROUND),
    ];
    if (input.supplierPartyIds.length === 0) return { areas: [], firmRoundLineage, eligibilityRoundLineage };
    const rows = await rowsOf<AreaRow>(snapshot, recentBidAreasQuery(input));
    return {
      areas: rows.map((row) => ({
        area: { codeValueId: bigintValue(row.code_value_id), code: row.code, scheme: row.scheme, label: observedLabel(row.label) },
        count: row.count,
      })),
      firmRoundLineage,
      eligibilityRoundLineage,
    };
  }
}

/**
 * @module 책임: 지난 1년 넣은 공고 요약 port를 업체 회차 mart(`mart.firm_round_entry`)의 업체·개찰 시각 PK 범위에서 출발해 참가제한지역 회차 mart와
 * 회차 요약 mart의 공고 PK로 지역·품목을 붙여 세는 SQL 하나와, 세 build의 계보 읽기로 구현한다(#1325).
 *
 * 품목을 업체 회차 mart의 품목 열에서 읽지 않는 까닭은 그 열이 core의 품목 코드 연결이 정확히 하나인 공고에만 있어서다. 원자가 둘 이상인 공고와
 * 코드 연결을 수집하기 전에 개찰한 공고가 모두 "모름"이 된다.
 * 회차 요약의 다리 표(`mart.org_round_summary_item`)는 원자를 모두 갖고, 요약 줄의 라벨이 품목 칸이 비었던 공고를 가려 준다.
 */
import { auctionItemAtomSchema, AUCTION_ITEM_ATOMS } from "@eatbid/contracts";
import { sql, type SQL } from "drizzle-orm";

import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";
import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { rowsOf } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import type { AuctionReadDatabase } from "../../../infrastructure/drizzle/drizzle-auction-reader";
import { ELIGIBILITY_ROUND } from "../../../infrastructure/drizzle/drizzle-award-points-reader";
import { activeMartBuildId, ORG_ROUND_SUMMARY, readActiveMartBuildLineage } from "../../../infrastructure/drizzle/drizzle-mart-build-reader";
import { eligibilityAreaCodeCte } from "../../../infrastructure/drizzle/eligibility-area-sql";
import { FIRM_ROUND_ENTRY_MART } from "../../../shared/firm-round/infrastructure/drizzle/firm-round-source-reader";
import { itemAtomCte } from "../../../infrastructure/drizzle/open-auction-queries";
import { bigintValue, observedLabel, type EligibilityAreaJson } from "../../../infrastructure/drizzle/postgres-row-values";
import type { BidHistoryReader, BidHistoryRecord, BidHistoryTallyRecord } from "../../application/bid-history-reader";

type TallyInput = Parameters<BidHistoryReader["tally"]>[1];

type TallyRow = Readonly<{
  /** null이면 업체 전부를 합친 줄이다. */
  supplier_party_id: string | bigint | null;
  notice_count: number;
  unknown_area_count: number;
  empty_item_count: number;
  unknown_item_count: number;
  areas: readonly (EligibilityAreaJson & Readonly<{ count: number }>)[];
  items: readonly Readonly<{ code_value_id: string; code: string; count: number }>[];
}>;

/**
 * 업체마다 한 줄과 합친 한 줄(업체 null)이다. 합친 줄은 업체 줄을 더하지 않고 서로 다른 공고에서 다시 센다 — 업체 둘이 같은 공고에 넣은 수를 두 번
 * 세지 않는다. 지역과 품목은 공고마다 배열로 한 번만 읽는다. 조인으로 붙이면 지역 여럿 × 품목 여럿만큼 줄이 불어 수가 틀어진다.
 */
export function bidHistoryTallyQuery(input: TallyInput): SQL {
  return sql`
    with ${eligibilityAreaCodeCte()},
    ${itemAtomCte()},
    own as materialized (
      select entry.supplier_party_id, entry.auction_attempt_id
        from mart.firm_round_entry entry
       where entry.build_id = ${activeMartBuildId(FIRM_ROUND_ENTRY_MART)}
         and entry.supplier_party_id = any(${bigintArrayLiteral(input.supplierPartyIds)}::bigint[])
         and entry.opened_at >= ${input.openedFrom.toString()}::timestamptz
         and entry.opened_at < ${input.openedBefore.toString()}::timestamptz
    ), notice as materialized (
      select attempt.auction_attempt_id,
             summary.auction_attempt_id is not null and summary.item_label is null as item_empty,
             array(select round_row.eligibility_area_code_value_id
                     from mart.eligibility_round round_row
                    where round_row.build_id = ${activeMartBuildId(ELIGIBILITY_ROUND)}
                      and round_row.auction_attempt_id = attempt.auction_attempt_id) as area_ids,
             array(select bridge.item_code_value_id
                     from mart.org_round_summary_item bridge
                    where bridge.build_id = summary.build_id
                      and bridge.auction_attempt_id = summary.auction_attempt_id) as item_ids
        from (select distinct own.auction_attempt_id from own) attempt
        left join mart.org_round_summary summary
          on summary.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
         and summary.auction_attempt_id = attempt.auction_attempt_id
    ), scoped as materialized (
      select own.supplier_party_id, notice.item_empty, notice.area_ids, notice.item_ids
        from own join notice on notice.auction_attempt_id = own.auction_attempt_id
      union all
      select null::bigint, notice.item_empty, notice.area_ids, notice.item_ids from notice
    ), tally as (
      select scoped.supplier_party_id,
             count(*)::int as notice_count,
             (count(*) filter (where cardinality(scoped.area_ids) = 0))::int as unknown_area_count,
             (count(*) filter (where cardinality(scoped.item_ids) = 0 and scoped.item_empty))::int as empty_item_count,
             (count(*) filter (where cardinality(scoped.item_ids) = 0 and not scoped.item_empty))::int as unknown_item_count
        from scoped
       group by scoped.supplier_party_id
    ), area_total as materialized (
      select counted.supplier_party_id,
             json_agg(json_build_object('code_value_id', code.code_value_id::text, 'code', code.code, 'scheme', code.scheme,
                                        'label', code.label, 'count', counted.count)
                      order by counted.count desc, code.code) as areas
        from (select scoped.supplier_party_id, area.code_value_id, count(*)::int as count
                from scoped cross join lateral unnest(scoped.area_ids) as area(code_value_id)
               group by scoped.supplier_party_id, area.code_value_id) counted
        join eligibility_area_code code on code.code_value_id = counted.code_value_id
       group by counted.supplier_party_id
    ), item_total as materialized (
      select counted.supplier_party_id,
             json_agg(json_build_object('code_value_id', atom.code_value_id::text, 'code', atom.code, 'count', counted.count)) as items
        from (select scoped.supplier_party_id, item.code_value_id, count(*)::int as count
                from scoped cross join lateral unnest(scoped.item_ids) as item(code_value_id)
               group by scoped.supplier_party_id, item.code_value_id) counted
        join item_atom atom on atom.code_value_id = counted.code_value_id
       group by counted.supplier_party_id
    )
    select tally.supplier_party_id::text, tally.notice_count, tally.unknown_area_count, tally.empty_item_count, tally.unknown_item_count,
           coalesce(area_total.areas, '[]'::json) as areas,
           coalesce(item_total.items, '[]'::json) as items
      from tally
      left join area_total on area_total.supplier_party_id is not distinct from tally.supplier_party_id
      left join item_total on item_total.supplier_party_id is not distinct from tally.supplier_party_id`;
}

function tallyOf(row: TallyRow): BidHistoryTallyRecord {
  return {
    noticeCount: row.notice_count,
    areas: row.areas.map((entry) => ({
      area: { codeValueId: bigintValue(entry.code_value_id), code: entry.code, scheme: entry.scheme, label: observedLabel(entry.label) },
      count: entry.count,
    })),
    unknownAreaCount: row.unknown_area_count,
    // 어휘 밖 코드는 체계가 여덟만 심으므로 생길 수 없고, 생기면 조용히 빼지 않고 여기서 끊는다(AGENTS 3).
    items: row.items
      .map((entry) => ({ itemCodeValueId: bigintValue(entry.code_value_id), item: auctionItemAtomSchema.parse(entry.code), count: entry.count }))
      .sort((left, right) => AUCTION_ITEM_ATOMS.indexOf(left.item) - AUCTION_ITEM_ATOMS.indexOf(right.item)),
    emptyItemCount: row.empty_item_count,
    unknownItemCount: row.unknown_item_count,
  };
}

export class DrizzleBidHistoryReader implements BidHistoryReader {
  async tally(snapshot: TransactionHandle, input: TallyInput): Promise<BidHistoryRecord> {
    // 계보는 수와 같은 스냅샷에서 읽는다 — 그 사이 build가 바뀌면 다른 build의 수에 이 계보를 붙이게 된다.
    const database = transactionDatabase(snapshot) as AuctionReadDatabase;
    const lineages = {
      firmRoundLineage: await readActiveMartBuildLineage(database, FIRM_ROUND_ENTRY_MART),
      eligibilityRoundLineage: await readActiveMartBuildLineage(database, ELIGIBILITY_ROUND),
      roundSummaryLineage: await readActiveMartBuildLineage(database, ORG_ROUND_SUMMARY),
    };
    if (Object.values(lineages).some((lineage) => lineage === null)) return { tallies: null, ...lineages };
    if (input.supplierPartyIds.length === 0) return { tallies: { total: null, bySupplierParty: new Map() }, ...lineages };

    const rows = await rowsOf<TallyRow>(snapshot, bidHistoryTallyQuery(input));
    const total = rows.find((row) => row.supplier_party_id === null);
    const bySupplierParty = new Map(rows.flatMap((row) =>
      row.supplier_party_id === null ? [] : [[bigintValue(row.supplier_party_id), tallyOf(row)] as const]));
    return { tallies: { total: total === undefined ? null : tallyOf(total), bySupplierParty }, ...lineages };
  }
}

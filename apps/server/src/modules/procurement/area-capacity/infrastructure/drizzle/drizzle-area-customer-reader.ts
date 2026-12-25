/**
 * @module 책임: 사업장마다 드는 지역 port를 등록 사업장, 업체 회차 mart(`mart.firm_round_entry`)의 업체·개찰 시각 PK 범위, 참가제한지역 회차 mart
 * (`mart.eligibility_round`)의 공고 PK와 고른 지역으로 읽는 SQL 하나로 구현한다(#1435).
 *
 * 업체 상세의 "주로 낸 지역"(`firmMainAreasQuery`)을 쓰지 않는 까닭은 그 규칙이 공고가 적거나 한 지역에 몰리지 않은 업체를 정하지 않음으로 두어서다.
 * 자리는 그런 사업장도 가장 많이 넣은 지역에 세어야 한다.
 */
import { sql, type SQL } from "drizzle-orm";

import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";
import { supplierPartyOf } from "../../../../../platform/database/supplier-party-of-number";
import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { rowsOf } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import type { AuctionReadDatabase } from "../../../infrastructure/drizzle/drizzle-auction-reader";
import { ELIGIBILITY_ROUND } from "../../../infrastructure/drizzle/drizzle-award-points-reader";
import { activeMartBuildId, readActiveMartBuildLineage } from "../../../infrastructure/drizzle/drizzle-mart-build-reader";
import { eligibilityAreaCodeCte, seatAreaCte } from "../../../infrastructure/drizzle/eligibility-area-sql";
import { supplierPartyLabelSql } from "../../../infrastructure/drizzle/organization-label-sql";
import { bigintValue, eligibilityAreaRecord, observedLabel, type EligibilityAreaJson } from "../../../infrastructure/drizzle/postgres-row-values";
import { FIRM_ROUND_ENTRY_MART } from "../../../shared/firm-round/infrastructure/drizzle/firm-round-source-reader";
import type { AreaBusinessesRecord, AreaCustomerReader } from "../../application/area-customer-reader";

type ReadInput = Parameters<AreaCustomerReader["read"]>[1];

type BusinessRow = Readonly<{
  registered_business_id: string;
  workspace_id: string;
  business_number: string;
  label: string | null;
  notice_count: number | null;
  top_areas: readonly (EligibilityAreaJson & Readonly<{ count: number }>)[];
  chosen_areas: readonly EligibilityAreaJson[];
}>;

const AREA_KEYS = sql`'code_value_id', area.code_value_id::text, 'code', area.code, 'scheme', area.scheme, 'label', area.label`;

/**
 * 지난 투찰과 고른 지역은 둘 다 `seat_area`가 정한 자리로 바꿔 센다. 한 공고가 같은 자리를 두 번 내지 않는다 — 시도로 모으는 자리는 그 지역만 연 공고에서만
 * 세고, 나머지는 코드마다 자리가 다르다. 업체를 하나로 잇지 못한 사업장의 공고 수는 0이 아니라 null이다(AGENTS 3).
 */
export function areaBusinessesQuery(input: ReadInput): SQL {
  return sql`
    with ${eligibilityAreaCodeCte()},
    ${seatAreaCte()},
    business as materialized (
      select registration.registered_business_id, registration.workspace_id, registration.business_number, registration.registered_at,
             case when party.supplier_party_count = 1 then party.supplier_party_id end as supplier_party_id
        from app.registered_business registration
        left join lateral ${supplierPartyOf(sql`registration.business_number`)} party on true
       where registration.revoked_at is null
         and registration.workspace_id = any(${bigintArrayLiteral(input.workspaceIds)}::bigint[])
    ), entry as materialized (
      select bid.supplier_party_id, bid.auction_attempt_id
        from (select distinct business.supplier_party_id from business where business.supplier_party_id is not null) party
        join mart.firm_round_entry bid
          on bid.build_id = ${activeMartBuildId(FIRM_ROUND_ENTRY_MART)}
         and bid.supplier_party_id = party.supplier_party_id
         and bid.opened_at >= ${input.openedFrom.toString()}::timestamptz
         and bid.opened_at < ${input.openedBefore.toString()}::timestamptz
    ), entered as (
      select entry.supplier_party_id, count(*)::int as notice_count from entry group by entry.supplier_party_id
    ), ranked as (
      select entry.supplier_party_id, seat_area.code_value_id, count(*)::int as notice_count,
             rank() over (partition by entry.supplier_party_id order by count(*) desc) as position
        from entry
        join mart.eligibility_round round_row
          on round_row.build_id = ${activeMartBuildId(ELIGIBILITY_ROUND)}
         and round_row.auction_attempt_id = entry.auction_attempt_id
        join seat_area
          on seat_area.opened_code_value_id = round_row.eligibility_area_code_value_id
         and not (seat_area.undivided and round_row.joint_area)
       group by entry.supplier_party_id, seat_area.code_value_id
    ), top_area as materialized (
      select ranked.supplier_party_id, json_agg(json_build_object(${AREA_KEYS}, 'count', ranked.notice_count) order by area.code) as areas
        from ranked
        join eligibility_area_code area on area.code_value_id = ranked.code_value_id
       where ranked.position = 1
       group by ranked.supplier_party_id
    )
    select business.registered_business_id::text, business.workspace_id::text, business.business_number,
           case when business.supplier_party_id is not null then ${supplierPartyLabelSql(sql`business.supplier_party_id`)} end as label,
           case when business.supplier_party_id is not null then coalesce(entered.notice_count, 0) end as notice_count,
           coalesce(top_area.areas, '[]'::json) as top_areas,
           coalesce((select json_agg(json_build_object(${AREA_KEYS}) order by area.code)
                       from eligibility_area_code area
                      where area.code_value_id in (
                              select seat_area.code_value_id
                                from app.registered_business_eligibility_area chosen
                                join seat_area on seat_area.opened_code_value_id = chosen.eligibility_area_code_value_id
                               where chosen.registered_business_id = business.registered_business_id)), '[]'::json) as chosen_areas
      from business
      left join entered on entered.supplier_party_id = business.supplier_party_id
      left join top_area on top_area.supplier_party_id = business.supplier_party_id
     order by business.workspace_id, business.registered_at, business.registered_business_id`;
}

export class DrizzleAreaCustomerReader implements AreaCustomerReader {
  async read(snapshot: TransactionHandle, input: ReadInput): Promise<AreaBusinessesRecord> {
    // 계보는 수와 같은 스냅샷에서 읽는다 — 그 사이 build가 바뀌면 다른 build의 수에 이 계보를 붙이게 된다.
    const database = transactionDatabase(snapshot) as AuctionReadDatabase;
    const lineages = {
      firmRoundLineage: await readActiveMartBuildLineage(database, FIRM_ROUND_ENTRY_MART),
      eligibilityRoundLineage: await readActiveMartBuildLineage(database, ELIGIBILITY_ROUND),
    };
    if (input.workspaceIds.length === 0) return { businesses: [], ...lineages };
    const rows = await rowsOf<BusinessRow>(snapshot, areaBusinessesQuery(input));
    return {
      businesses: rows.map((row) => ({
        registeredBusinessId: bigintValue(row.registered_business_id),
        workspaceId: bigintValue(row.workspace_id),
        businessNumber: row.business_number,
        label: observedLabel(row.label),
        // 업체 회차 build가 없으면 넣은 공고를 읽지 못한 것이지 0건이 아니다.
        noticeCount: lineages.firmRoundLineage === null ? null : row.notice_count,
        topBidAreas: row.top_areas.map((entry) => ({ area: eligibilityAreaRecord(entry), noticeCount: entry.count })),
        chosenAreas: row.chosen_areas.map(eligibilityAreaRecord),
      })),
      ...lineages,
    };
  }
}

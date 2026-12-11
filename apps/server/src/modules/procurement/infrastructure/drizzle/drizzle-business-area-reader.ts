/**
 * @module 책임: 등록 사업장마다 지난 투찰의 eaT 참가제한지역과 운영자가 정한 지역을 한 SQL로 읽어 출처를 가리는 port 구현이다(#419).
 *
 * 사업자번호→업체 연결은 계정 모듈의 등록 조회를 그대로 쓴다. 정확 대조와 "번호 하나가 업체 둘을 가리키면 고르지 않는다"는 규칙이
 * 두 곳에 살면 내 사업장 화면과 넣을 공고가 서로 다른 업체를 이 사업장으로 읽는다(ADR 0032 §7).
 */
import { sql, type SQL } from "drizzle-orm";

import { readBusinesses } from "../../../account/infrastructure/drizzle/registered-business-queries";
import { rows, type AccountDatabase } from "../../../account/infrastructure/drizzle/account-sql";
import { latestRevisionOrder } from "../../../../platform/database/latest-revision-order";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import type { BusinessAreaReader, BusinessAreaRecord, BusinessAreaWindow } from "../../application/business-area-reader";
import { ELIGIBILITY_AREA_ROLE, eligibilityAreaCodeCte } from "./eligibility-area-sql";
import { bigintValue, eligibilityAreaRecords, type EligibilityAreaJson } from "./postgres-row-values";

type AreaRow = Readonly<{
  registered_business_id: string;
  bid_areas: readonly EligibilityAreaJson[] | null;
  operator_areas: readonly EligibilityAreaJson[] | null;
  sole_area_ids: readonly string[] | null;
}>;

const areaJson = sql`json_agg(json_build_object(
  'code_value_id', code.code_value_id::text, 'code', code.code, 'scheme', code.scheme, 'label', code.label
) order by code.code)`;

/**
 * 사업장마다 창 안에서 넣은 회차의 최신 개정본 하나가 가진 참가제한지역 코드와, 운영자가 정한 코드를 함께 싣는다. 둘 다 참가제한지역
 * 체계 CTE와 조인해 다른 체계 코드가 섞이지 않게 한다(AGENTS 6). 최신 개정본만 보는 이유는 공고가 정정으로 지역을 바꾸면 옛 지역은
 * 그 사업장이 받은 제한이 아니기 때문이다. 업체 명단은 `bid_submission_supplier_party_opened_idx`로 업체·개찰 시각 범위만 읽는다.
 */
export function businessAreaQuery(
  businessIds: readonly bigint[],
  partyIds: readonly (bigint | null)[],
  window: BusinessAreaWindow,
): SQL {
  const from = window.openedFrom.toString();
  const before = window.openedBefore.toString();
  // 연결되지 않은 사업장은 0으로 싣는다. 업체 id는 양수라 0과 맞는 명단 줄이 없다.
  const parties = partyIds.map((party) => party ?? 0n);
  return sql`
    with ${eligibilityAreaCodeCte()},
    business as (
      select pair.registered_business_id, pair.supplier_party_id
        from unnest(${bigintArrayLiteral(businessIds)}::bigint[], ${bigintArrayLiteral(parties)}::bigint[])
             as pair(registered_business_id, supplier_party_id)
    ), own as (
      select distinct business.registered_business_id, bid.auction_attempt_id
        from business
        join core.bid_submission bid on bid.supplier_party_id = business.supplier_party_id
       where bid.opened_at >= ${from}::timestamptz
         and bid.opened_at < ${before}::timestamptz
    ), round as (
      select distinct on (own.registered_business_id, own.auction_attempt_id)
             own.registered_business_id, revision.auction_revision_id
        from own
        join core.auction_revision revision on revision.auction_attempt_id = own.auction_attempt_id
       order by own.registered_business_id, own.auction_attempt_id, ${latestRevisionOrder("revision")}
    ), bid_area as (
      -- sole: 그 개정본의 참가제한지역이 이 코드 하나뿐이다. 학교 그림의 "내 시군구"는 이런 공고에서 나온 코드만 쓴다.
      select round.registered_business_id, link.code_value_id, bool_or(area_count.n = 1) as sole
        from round
        join core.auction_revision_code_value link
          on link.auction_revision_id = round.auction_revision_id
         and link.role = ${ELIGIBILITY_AREA_ROLE}
        cross join lateral (
          select count(*) as n
            from core.auction_revision_code_value other
           where other.auction_revision_id = round.auction_revision_id
             and other.role = ${ELIGIBILITY_AREA_ROLE}
        ) area_count
       group by round.registered_business_id, link.code_value_id
    )
    select business.registered_business_id::text as registered_business_id,
           (select ${areaJson}
              from bid_area
              join eligibility_area_code code on code.code_value_id = bid_area.code_value_id
             where bid_area.registered_business_id = business.registered_business_id) as bid_areas,
           (select array_agg(bid_area.code_value_id::text order by bid_area.code_value_id)
              from bid_area
             where bid_area.registered_business_id = business.registered_business_id and bid_area.sole) as sole_area_ids,
           (select ${areaJson}
              from app.registered_business_eligibility_area chosen
              join eligibility_area_code code on code.code_value_id = chosen.eligibility_area_code_value_id
             where chosen.registered_business_id = business.registered_business_id) as operator_areas
      from business`;
}

export class DrizzleBusinessAreaReader implements BusinessAreaReader {
  constructor(private readonly database: AccountDatabase) {}

  async read(workspaceId: bigint, window: BusinessAreaWindow): Promise<readonly BusinessAreaRecord[]> {
    const businesses = await readBusinesses(this.database, workspaceId);
    if (businesses.length === 0) return [];
    const result = await this.database.execute(businessAreaQuery(
      businesses.map((business) => business.registeredBusinessId),
      businesses.map((business) => business.supplier.kind === "linked" ? business.supplier.supplierPartyId : null),
      window,
    ));
    const byBusiness = new Map(rows<AreaRow>(result).map((row) => [bigintValue(row.registered_business_id), row]));
    // 등록 순서를 그대로 지킨다. 화면이 사업장 목록과 같은 순서로 지역을 읽는다.
    return businesses.map((business): BusinessAreaRecord => {
      const row = byBusiness.get(business.registeredBusinessId);
      const bidAreas = eligibilityAreaRecords(row?.bid_areas ?? null);
      if (bidAreas !== null && bidAreas.length > 0) {
        return {
          registeredBusinessId: business.registeredBusinessId,
          source: "past-bids",
          areas: bidAreas,
          soleAreaIds: (row?.sole_area_ids ?? []).map((id) => bigintValue(id)),
        };
      }
      const operatorAreas = eligibilityAreaRecords(row?.operator_areas ?? null);
      if (operatorAreas !== null && operatorAreas.length > 0) {
        return { registeredBusinessId: business.registeredBusinessId, source: "operator", areas: operatorAreas };
      }
      return { registeredBusinessId: business.registeredBusinessId, source: "unset", areas: [] };
    });
  }
}

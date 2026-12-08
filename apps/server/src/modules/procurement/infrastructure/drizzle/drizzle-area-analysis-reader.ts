/**
 * @module 책임: 심화 분석 port를 활성 회차 요약 revision의 참가제한지역 정확 일치·명단 업체별 최저 투찰·단독입찰 처리 방법·낙찰 결정에
 * 대한 집합 SQL로 구현한다.
 *
 * 회차 사실(하한 위 최저·명단 줄 수·단독입찰·낙찰 결정)은 공고 장부와 같은 `ledgerRoundsCte`가 센다. 지역 회차는 수백~수천이라
 * 단독입찰 처리 방법을 회차마다 lateral로 읽지 않고 `latestSoloBidCte`로 한 번에 읽는다.
 */
import { CODE_SCHEME_NAMES } from "@eatbid/contracts";
import { sql, type SQL } from "drizzle-orm";

import type { AuctionLedgerWindow } from "../../application/auction-ledger-reader";
import type {
  AreaAnalysisFactRecord,
  AreaAnalysisReader,
  AreaAnalysisScope,
  EligibilityAreaRecord,
} from "../../application/area-analysis-reader";
import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { BidRate } from "@eatbid/domain";
import {
  factOf,
  latestSoloBidCte,
  ledgerRoundsCte,
  rowsOf,
  usableRate,
  windowPredicate,
  type FactRow,
} from "./drizzle-auction-ledger-reader";
import { activeMartBuildId, ORG_ROUND_SUMMARY } from "./drizzle-mart-build-reader";
import { ELIGIBILITY_AREA_ROLE, eligibilityAreaCodeCte } from "./eligibility-area-sql";
import { bigintValue, observedLabel } from "./postgres-row-values";

type AreaFactRow = Omit<FactRow, "supplier_party_id"> & Readonly<{
  supplier_party_id: string | bigint | null;
  supplier_label: string | null;
}>;

/**
 * 지역 회차는 활성 요약 revision(최신 revision 고정)에 붙은 참가제한지역으로 고른다. 이용권 자리 배정도 최신 revision의 제한지역을
 * 읽으므로 두 화면의 공고 수가 같다. 시도 `전체` 코드로 넓히지 않는다 — 고른 코드가 붙은 공고만이다(AGENTS 6).
 */
export function areaAnalysisFactsQuery(scope: AreaAnalysisScope): SQL {
  return sql`
    with area_rounds as materialized (
      select summary.*
        from mart.org_round_summary summary
       where summary.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
         and summary.floor_rate = ${scope.floorRate}::numeric
         and summary.quarantine_reason is null
         and summary.opened_at is not null
         and ${windowPredicate(sql`summary.opened_at`, scope)}
         and exists (
           select 1 from core.auction_revision_code_value link
            where link.auction_revision_id = summary.auction_revision_id
              and link.role = ${ELIGIBILITY_AREA_ROLE}
              and link.code_value_id = ${scope.eligibilityAreaId}::bigint
         )
    ), ${latestSoloBidCte(sql`select auction_attempt_id from area_rounds`)},
    ${ledgerRoundsCte(
      sql`area_rounds summary`,
      scope,
      sql`left join latest_solo_bid solo_bid on solo_bid.auction_attempt_id = summary.auction_attempt_id`,
    )}, bidders as (
      -- 명단을 회차마다 한 번 훑어 (revision, 업체)로 묶는다. 업체 표와 내 줄이 같은 묶음을 읽는다.
      select bid.auction_revision_id, bid.supplier_party_id, count(*)::integer as bid_count,
             max(bid.supplier_label) as supplier_label,
             min(bid.bid_rate) filter (where ${usableRate(sql`bid`)}) as lowest_rate,
             min(bid.bid_rate) filter (where ${usableRate(sql`bid`)} and bid.bid_rate >= rounds.floor_rate) as lowest_valid_rate
        from rounds
        join core.bid_submission bid
          on bid.auction_revision_id = rounds.auction_revision_id
         and bid.opened_at = rounds.opened_at
       group by bid.auction_revision_id, bid.supplier_party_id
    )
    select rounds.auction_attempt_id, bidders.supplier_party_id, bidders.supplier_label,
           rounds.opened_at, rounds.organization_id, rounds.organization_label,
           rounds.display_bid_no, rounds.title, rounds.base_amount::text as base_amount,
           nullif(rounds.planned_amount, 0)::text as planned_amount, rounds.currency,
           rounds.floor_rate::text as floor_rate, rounds.roster_observed, rounds.bidder_count,
           rounds.lowest_valid_rate::text as lowest_valid_rate,
           coalesce(bidders.bid_count, 0) as own_bid_count, bidders.lowest_rate::text as own_lowest_rate,
           bidders.lowest_valid_rate::text as own_lowest_valid_rate,
           rounds.valid_supplier_count, rounds.solo_bid_code,
           rounds.award_supplier_party_id, rounds.award_rate::text as award_rate
      from rounds
      left join bidders on bidders.auction_revision_id = rounds.auction_revision_id
     order by rounds.opened_at, rounds.auction_attempt_id, bidders.supplier_party_id
  `;
}

/** 업체가 넣은 회차(업체·개찰 시각 색인)에서 출발한다. 지역 회차 전부를 먼저 훑지 않는다. */
export function mostSubmittedAreaQuery(input: AuctionLedgerWindow & { readonly supplierPartyId: bigint; readonly floorRate: BidRate }): SQL {
  return sql`
    with mine as (
      select distinct own_bid.auction_attempt_id, own_bid.auction_revision_id
        from core.bid_submission own_bid
       where own_bid.supplier_party_id = ${input.supplierPartyId}::bigint
         and ${windowPredicate(sql`own_bid.opened_at`, input)}
    )
    select link.code_value_id
      from mine
      join mart.org_round_summary summary
        on summary.auction_attempt_id = mine.auction_attempt_id
       and summary.auction_revision_id = mine.auction_revision_id
       and summary.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
      join core.auction_revision_code_value link
        on link.auction_revision_id = summary.auction_revision_id
       and link.role = ${ELIGIBILITY_AREA_ROLE}
      join core.code_value code on code.code_value_id = link.code_value_id
      join core.code_scheme scheme
        on scheme.code_scheme_id = code.code_scheme_id
       and scheme.namespace = ${CODE_SCHEME_NAMES.eligibilityArea}
     where summary.floor_rate = ${input.floorRate}::numeric
       and summary.quarantine_reason is null
     group by link.code_value_id, code.code
     -- 시도 전체 코드(앞 두 자리 + 000, 이 체계의 소스 형식 사실)는 시군구가 없을 때만 고른다. 같은 수면 작은 id로 정해 답이 흔들리지 않는다.
     order by right(code.code, 3) = '000', count(distinct summary.auction_attempt_id) desc, link.code_value_id
     limit 1
  `;
}

function areaFactOf(row: AreaFactRow): AreaAnalysisFactRecord {
  // 명단 업체가 없는 회차 줄은 업체 칸만 비어 있다. 회차 칸은 장부 사실과 같은 변환을 쓴다.
  const fact = factOf({ ...row, supplier_party_id: row.supplier_party_id ?? "0" });
  return {
    ...fact,
    supplierPartyId: row.supplier_party_id === null ? null : bigintValue(row.supplier_party_id),
    supplierLabel: observedLabel(row.supplier_label),
  };
}

export class DrizzleAreaAnalysisReader implements AreaAnalysisReader {
  async findArea(snapshot: TransactionHandle, eligibilityAreaId: bigint): Promise<EligibilityAreaRecord | null> {
    const [row] = await rowsOf<{ code_value_id: string | bigint; code: string; scheme: string; label: string | null }>(snapshot, sql`
      with ${eligibilityAreaCodeCte()}
      select code_value_id, code, scheme, label from eligibility_area_code where code_value_id = ${eligibilityAreaId}::bigint`);
    return row === undefined ? null : {
      codeValueId: bigintValue(row.code_value_id),
      code: row.code,
      scheme: row.scheme,
      label: observedLabel(row.label),
    };
  }

  async mostSubmittedArea(
    snapshot: TransactionHandle,
    input: AuctionLedgerWindow & { readonly supplierPartyId: bigint; readonly floorRate: BidRate },
  ): Promise<bigint | null> {
    const [row] = await rowsOf<{ code_value_id: string | bigint }>(snapshot, mostSubmittedAreaQuery(input));
    return row === undefined ? null : bigintValue(row.code_value_id);
  }

  async findFacts(snapshot: TransactionHandle, scope: AreaAnalysisScope): Promise<readonly AreaAnalysisFactRecord[]> {
    return (await rowsOf<AreaFactRow>(snapshot, areaAnalysisFactsQuery(scope))).map(areaFactOf);
  }
}

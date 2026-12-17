/**
 * @module 책임: 지역 회차 고르기(`areaRoundsCte`)와 지역 둘러보기(#757)가 더 읽는 집합 SQL — 지역 참여 수 가운데 값, 같은 시도
 * 시군구 회차 수, 지역의 마감 전 공고 — 를 소유한다. 심화 분석 줄도 같은 회차 고르기를 써서 순위·견주기의 수가 지역 화면의 공고 수와 같다.
 */
import { sql, type SQL } from "drizzle-orm";
import type { BidRate, Temporal } from "@eatbid/domain";

import type { AuctionLedgerWindow } from "../../application/auction-ledger-reader";
import type { AreaAnalysisScope } from "../../application/area-analysis-reader";
import { windowPredicate } from "./drizzle-auction-ledger-reader";
import { activeMartBuildId, ORG_ROUND_SUMMARY } from "./drizzle-mart-build-reader";
import { ELIGIBILITY_AREA_ROLE, eligibilityAreaCodeCte } from "./eligibility-area-sql";
import { OPEN_AUCTION_SNAPSHOT, openScopePredicate } from "./open-auction-queries";

/**
 * 지역 회차는 활성 요약 revision(최신 revision 고정)에 붙은 참가제한지역으로 고른다. 이용권 자리 배정도 최신 revision의 제한지역을
 * 읽으므로 두 화면의 공고 수가 같다. 시도 `전체` 코드로 넓히지 않는다 — 고른 코드가 붙은 공고만이다(AGENTS 6).
 *
 * 지역 link(`auction_revision_code_value_eligibility_area_idx`)에서 출발한다. 요약에서 출발하면 창 안 요약 전체(12달 약 10만 행)를
 * 훑은 뒤 회차마다 지역을 찾아, 회차 80인 지역도 0.3초가 바닥이었다(#757, 기획 §7.2). 고른 코드의 link는 개정본마다 한 줄이고 요약은
 * 회차마다 활성 개정본 하나라, 개정본까지 맞춰 이으면 요약에서 출발한 것과 같은 회차 집합이다(운영 결과 diff 0, PR 본문).
 */
export function areaRoundsCte(scope: AreaAnalysisScope): SQL {
  return sql`area_rounds as materialized (
      select summary.*
        from core.auction_revision_code_value link
        join core.auction_revision revision on revision.auction_revision_id = link.auction_revision_id
        join mart.org_round_summary summary
          on summary.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
         and summary.auction_attempt_id = revision.auction_attempt_id
         and summary.auction_revision_id = link.auction_revision_id
       where link.code_value_id = ${scope.eligibilityAreaId}::bigint
         and link.role = ${ELIGIBILITY_AREA_ROLE}
         and summary.floor_rate = ${scope.floorRate}::numeric
         and summary.quarantine_reason is null
         and summary.opened_at is not null
         and ${windowPredicate(sql`summary.opened_at`, scope)}
    )`;
}

/**
 * 지역 회차마다 명단 업체 수(한 업체의 여러 줄은 하나)를 세어 가운데 값을 낸다. 명단 관측은 장부와 같은 판정(요약 revision의
 * `roster_submission_count`)이고, 명단은 장부처럼 그 revision·개찰 시각의 줄이다. 가운데 값은 아래쪽 가운데라 실제 회차 하나의 수다.
 */
export function areaParticipationQuery(scope: AreaAnalysisScope): SQL {
  return sql`
    with ${areaRoundsCte(scope)}, per_round as (
      select rounds.auction_attempt_id,
             revision.roster_submission_count is not null as roster_observed,
             count(distinct bid.supplier_party_id)::integer as suppliers
        from area_rounds rounds
        join core.auction_revision revision on revision.auction_revision_id = rounds.auction_revision_id
        left join core.bid_submission bid
          on bid.auction_revision_id = rounds.auction_revision_id
         and bid.opened_at = rounds.opened_at
       group by rounds.auction_attempt_id, revision.roster_submission_count
    )
    select count(*)::integer as rounds,
           count(*) filter (where roster_observed and suppliers > 0)::integer as roster_rounds,
           percentile_disc(0.5) within group (order by suppliers) filter (where roster_observed and suppliers > 0) as median
      from per_round`;
}

/**
 * 같은 시도의 시군구 지역마다 회차 수다. 지역 분석과 같은 회차 고르기(활성 요약 revision의 제한지역 정확 일치, 재공고 포함)라 순위의
 * 수와 그 지역 화면의 공고 수가 같다. 시도 `전체` 코드(앞 두 자리 + 000)는 순위에 넣지 않는다 — 시군구가 아니라 시도 하나다.
 */
export function sidoAreaCountsQuery(
  input: AuctionLedgerWindow & { readonly sidoPrefix: string; readonly floorRate: BidRate },
): SQL {
  return sql`
    with ${eligibilityAreaCodeCte()}
    select code.code_value_id, count(distinct summary.auction_attempt_id)::integer as rounds
      from eligibility_area_code code
      join core.auction_revision_code_value link
        on link.code_value_id = code.code_value_id
       and link.role = ${ELIGIBILITY_AREA_ROLE}
      join core.auction_revision revision on revision.auction_revision_id = link.auction_revision_id
      join mart.org_round_summary summary
        on summary.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
       and summary.auction_attempt_id = revision.auction_attempt_id
       and summary.auction_revision_id = link.auction_revision_id
     where left(code.code, 2) = ${input.sidoPrefix}
       and right(code.code, 3) <> '000'
       and summary.floor_rate = ${input.floorRate}::numeric
       and summary.quarantine_reason is null
       and summary.opened_at is not null
       and ${windowPredicate(sql`summary.opened_at`, input)}
     group by code.code_value_id`;
}

/**
 * 지역의 마감 전 공고다. 열림은 넣을 공고 목록과 같은 정의(활성 스냅샷에서 공고마다 가장 나중 관측, 마감 전이고 취소 표시 없음)이고,
 * 지역은 그 관측의 공고 조건 revision에 붙은 제한지역 코드 정확 일치다(목록의 제한지역 판정과 같은 revision).
 */
export function areaOpenAuctionsQuery(
  input: { readonly eligibilityAreaId: bigint; readonly floorRate: BidRate; readonly asOf: Temporal.Instant; readonly limit: number },
): SQL {
  return sql`
    with snapshot as (
      select distinct on (snapshot.auction_attempt_id)
             snapshot.auction_attempt_id, snapshot.organization_id, snapshot.organization_label, snapshot.title,
             snapshot.display_bid_no, snapshot.closes_at, snapshot.floor_rate, snapshot.terms_revision_id,
             snapshot.source_status_label
        from mart.open_auction_snapshot snapshot
       where snapshot.build_id = ${activeMartBuildId(OPEN_AUCTION_SNAPSHOT)}
       order by snapshot.auction_attempt_id, snapshot.observed_at desc
    ), area_open as (
      select snapshot.*
        from snapshot
       where snapshot.organization_id is not null
         and snapshot.floor_rate = ${input.floorRate}::numeric
         and ${openScopePredicate(sql`snapshot`, input.asOf.toString())}
         and exists (
           select 1 from core.auction_revision_code_value link
            where link.auction_revision_id = snapshot.terms_revision_id
              and link.code_value_id = ${input.eligibilityAreaId}::bigint
              and link.role = ${ELIGIBILITY_AREA_ROLE})
    )
    select auction_attempt_id, organization_id, organization_label, title, display_bid_no, closes_at,
           count(*) over ()::integer as total_count
      from area_open
     order by closes_at asc nulls last, auction_attempt_id
     limit ${input.limit}`;
}

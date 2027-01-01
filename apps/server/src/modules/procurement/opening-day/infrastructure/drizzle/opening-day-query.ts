/**
 * @module 책임: 개찰 하루의 공고 줄과 상태를 셀 묶음을 회차 요약에서 읽는 SQL, 그리고 하루 그림이 다루는 공고를 고르는 규칙을 소유한다
 * (ADR 0134 결정 3).
 *
 * 줄, 묶음, 개찰일 목록이 공고를 고르는 규칙(`selectableRound`)을 함께 쓴다 — 따로 쓰면 달력의 수, 지역 단추의 수, 그림의 공고 수가 갈린다.
 */
import { sql, type SQL } from "drizzle-orm";

import type { RoundSummaryRelation } from "../../../../../platform/database/round-summary/round-summary-relation";
import type { AuctionLedgerWindow } from "../../../application/auction-ledger-reader";
import { windowPredicate } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { organizationLabelSql } from "../../../infrastructure/drizzle/organization-label-sql";
import { awardedBidAmount } from "../../../shared/roster-amount/infrastructure/drizzle/roster-amount-sql";

/** 원천 공고 상태 이름이다(`BID_STT_NM`, docs/audit-source codebook). */
const CANCELLED_STATUS_NAME = "공고취소";
const FAILED_STATUS_NAME = "유찰";

/**
 * 창 안의 공고를 고르는 FROM·WHERE 조각이다(`summary`, `revision` 별칭). 격리와 취소를 빼는 규칙은 홈의 오늘 전국 개찰 수(`intake-openings`)와 같다.
 * 창은 시각 값으로 받아 build에 든 공고를 (build, 개찰 시각) 색인 범위로 읽는다.
 */
export function openingRounds(rounds: RoundSummaryRelation, input: AuctionLedgerWindow): SQL {
  return sql`
        from ${rounds.rows} summary
        join core.auction_revision revision on revision.auction_revision_id = summary.auction_revision_id
       where ${windowPredicate(sql`summary.opened_at`, input)}
         and ${selectableRound(sql`revision.source_status`)}`;
}

/**
 * 격리한 회차와 취소 공고를 뺀다. 낙찰이 있는 공고는 상태를 읽지 않고 고른다 — eaT는 취소 공고에 명단도 낙찰도 주지 않는다
 * (docs/evidence/source-boundary/2026-09-03-bid-roster-coverage.md). 이 순서 덕에 1년 치를 세는 목록이 개정본을 낙찰 없는 공고(약 10%)에서만 찾는다.
 *
 * @param sourceStatus 공고의 원천 상태를 읽는 식이다. 개정본을 이미 조인한 문장은 그 열을, 조인하지 않은 문장은 행마다 찾는 하위 질의를 준다.
 */
export function selectableRound(sourceStatus: SQL): SQL {
  return sql`summary.quarantine_reason is null
         and (summary.winner_supplier_party_id is not null or ${notCancelled(sourceStatus)})`;
}

export function notCancelled(sourceStatus: SQL): SQL {
  return sql`${sourceStatus} <> ${CANCELLED_STATUS_NAME}::text`;
}

/**
 * 상태를 정하는 네 관측이다. 낙찰 업체 열은 회차 요약이 같은 개정본의 낙찰 결정(업체 필수)에서 옮긴 것이라, 값이 있으면 eaT의 낙찰 결정이 있다는
 * 뜻이다.
 */
function stateColumns(): SQL {
  return sql`summary.opened_at,
             summary.winner_supplier_party_id is not null as awarded,
             revision.source_status = ${FAILED_STATUS_NAME}::text as source_failed,
             -- 줄 수 0은 "0곳이 넣었다"가 아니라 명단을 아직 못 받은 개정본이다. eaT는 개찰 전과 명단 공개 전에도 빈 명단을 보낸다(ADR 0041).
             coalesce(revision.roster_submission_count, 0) > 0 as roster_observed`;
}

/** 시도와 상태 관측이 모두 같은 공고의 수다. 개찰 시각이 하루에 수십 개라 묶음도 수백 줄이다. */
export function openingDayGroupsQuery(rounds: RoundSummaryRelation, input: AuctionLedgerWindow): SQL {
  return sql`
    select day_round.sido_id, day_round.opened_at, day_round.awarded, day_round.source_failed, day_round.roster_observed, count(*)::integer as count
      from (
        select summary.region_sido_code_value_id as sido_id, ${stateColumns()}
        ${openingRounds(rounds, input)}
      ) day_round
     group by day_round.sido_id, day_round.opened_at, day_round.awarded, day_round.source_failed, day_round.roster_observed`;
}

/**
 * 공고마다 한 줄이다. 명단은 (개정본, 개찰 시각)으로 공고마다 한 번만 훑어 업체 수, 하한미달 수, 낙찰 줄의 이름과 금액, 하한과의 거리 글을 함께 낸다. 개찰
 * 시각 등호가 있어야 연도 파티션을 실행 중에 잘라 낸다.
 *
 * 거리의 셈(ADR 0134 결정 3):
 * - 단위는 기초금액 대비 0.001%p이고 `|금액 − 하한 금액| × 100000 ÷ 기초금액`의 몫이다. `div`는 몫을 정확히 내린다 — 나눈 뒤 `floor`를 하면
 *   numeric 나눗셈의 반올림이 한 칸을 올릴 수 있다.
 * - 0.1%p(100칸) 밖은 0.01%p(10칸) 단위로 내린다. 하한 위인지 아래인지는 원 금액으로 가르므로 거리가 0이어도 뒤집히지 않는다.
 * - 같은 칸의 값은 하나만 남긴다. 정렬한 앞 값과 같으면 버리는 식이라 `distinct`를 따로 돌리지 않는다.
 */
export function openingDayRoundsQuery(rounds: RoundSummaryRelation, input: AuctionLedgerWindow & { readonly sidoCodeValueId: bigint | null }): SQL {
  const sidoFilter = input.sidoCodeValueId === null ? sql`` : sql`and summary.region_sido_code_value_id = ${input.sidoCodeValueId}::bigint`;
  return sql`
    with day_round as materialized (
      select summary.auction_attempt_id, summary.auction_revision_id, ${stateColumns()}, summary.organization_id, summary.item_label,
             summary.region_sido_code_value_id, summary.region_sigungu_code_value_id, summary.base_amount, summary.currency, summary.floor_rate,
             summary.day_floor_amount, summary.day_floor_bid_rate, summary.awarded_bid_rate, revision.title,
             -- 점은 낙찰이 나왔고 하한을 기초금액 대비로 옮길 수 있는 공고에만 있다.
             case when summary.winner_supplier_party_id is not null and summary.day_floor_bid_rate is not null then summary.day_floor_amount end as point_floor
      ${openingRounds(rounds, input)}
         ${sidoFilter}
    ), organization_label as materialized (
      -- 한 기관이 하루에 공고를 여럿 낸다. 이름은 기관마다 한 번만 찾는다.
      select day_organization.organization_id, ${organizationLabelSql(sql`day_organization.organization_id`)} as label
        from (select distinct day_round.organization_id from day_round) day_organization
    )
    select day_round.auction_attempt_id, day_round.opened_at, day_round.awarded, day_round.source_failed, day_round.roster_observed,
           organization_label.label as organization_label, day_round.title, day_round.item_label,
           day_round.region_sido_code_value_id, day_round.region_sigungu_code_value_id,
           day_round.base_amount::text as base_amount, day_round.currency, day_round.floor_rate::text as floor_rate,
           day_round.day_floor_bid_rate::text as floor_base_rate, day_round.awarded_bid_rate::text as award_base_rate,
           roster.bidder_count, roster.unobserved_amount_count,
           case when day_round.day_floor_amount is null then null else roster.below_floor_count end as below_floor_count,
           coalesce(roster.above_floor_points, '') as above_floor_points, coalesce(roster.below_floor_points, '') as below_floor_points,
           roster.award_name, roster.award_amount::text as award_amount
      from day_round
      left join organization_label on organization_label.organization_id = day_round.organization_id
      -- 개정본마다 한 줄이라 limit이 답을 바꾸지 않는다. 그냥 join하면 수집한 공고가 쌓인 날 planner가 낙찰 결정 전체를 읽는 merge로 바꾼다.
      left join lateral (
        select decision.awarded_roster_ordinal from core.award_decision decision where decision.auction_revision_id = day_round.auction_revision_id limit 1
      ) award on true
      cross join lateral (
        select count(*)::integer as bidder_count,
               count(*) filter (where bid.effective_amount is null)::integer as unobserved_amount_count,
               -- 하한미달은 원 아래까지 센 하한 금액과 견준다(mart의 비교 권위, time-and-value-contracts).
               count(*) filter (where bid.effective_amount < day_round.day_floor_amount)::integer as below_floor_count,
               string_agg((bid.gap - coalesce(bid.previous_gap, 0))::text, ',' order by bid.gap)
                 filter (where not bid.below and (bid.previous_gap is null or bid.gap > bid.previous_gap)) as above_floor_points,
               string_agg((bid.gap - coalesce(bid.previous_gap, 0))::text, ',' order by bid.gap)
                 filter (where bid.below and (bid.previous_gap is null or bid.gap > bid.previous_gap)) as below_floor_points,
               max(bid.supplier_label) filter (where bid.roster_ordinal = award.awarded_roster_ordinal) as award_name,
               ${awardedBidAmount(sql`bid`, sql`award`)} as award_amount
          from (
            select measured.*, lag(measured.gap) over (partition by measured.below order by measured.gap) as previous_gap
              from (
                select submission.roster_ordinal, submission.supplier_label, submission.effective_amount,
                       submission.effective_amount < day_round.point_floor as below,
                       case when exact.gap < 100 then exact.gap else exact.gap / 10 * 10 end as gap
                  from core.bid_submission submission
                  cross join lateral (
                    select div(abs(submission.effective_amount - day_round.point_floor) * 100000, day_round.base_amount)::bigint as gap
                  ) exact
                 where submission.auction_revision_id = day_round.auction_revision_id
                   and submission.opened_at = day_round.opened_at
              ) measured
          ) bid
      ) roster
     order by day_round.opened_at, day_round.auction_attempt_id`;
}

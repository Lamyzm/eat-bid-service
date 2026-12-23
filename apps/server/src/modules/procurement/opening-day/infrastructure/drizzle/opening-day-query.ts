/**
 * @module 책임: 개찰 하루의 공고 줄과 공고지역 시도별 수를 활성 회차 요약 한 build에서 읽는 SQL을 소유한다(ADR 0134 결정 3).
 *
 * 두 조회는 하루의 공고를 고르는 조각(`dayRounds`)을 함께 쓴다 — 따로 쓰면 지역 단추의 수와 그림의 공고 수가 갈린다.
 */
import { sql, type SQL } from "drizzle-orm";
import type { Temporal } from "@eatbid/domain";

import type { AuctionLedgerWindow } from "../../../application/auction-ledger-reader";
import { latestSoloBidCte, validBidColumns, windowPredicate } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { sidoShapeKeysCte } from "../../../infrastructure/drizzle/eligibility-area-sql";
import { organizationLabelSql } from "../../../infrastructure/drizzle/organization-label-sql";

/** 원천 공고 상태 이름이다(`BID_STT_NM`, docs/audit-source codebook). */
const CANCELLED_STATUS_NAME = "공고취소";
const FAILED_STATUS_NAME = "유찰";

interface DayInput extends AuctionLedgerWindow {
  readonly buildId: bigint;
}

/**
 * 그날의 공고를 고르는 FROM·WHERE 조각이다(`summary`, `revision` 별칭). 격리와 취소를 빼는 규칙은 홈의 오늘 전국 개찰 수(`intake-openings`)와 같다.
 * 하루 경계는 시각 값으로 받아 (build, 개찰 시각) 색인 범위로 읽는다.
 */
function dayRounds(input: DayInput): SQL {
  return sql`
        from mart.org_round_summary summary
        join core.auction_revision revision on revision.auction_revision_id = summary.auction_revision_id
       where summary.build_id = ${input.buildId}::bigint
         and ${windowPredicate(sql`summary.opened_at`, input)}
         and summary.quarantine_reason is null
         and revision.source_status <> ${CANCELLED_STATUS_NAME}::text`;
}

/** 시도마다 한 줄이고, 공고지역을 번역하지 못한 공고는 시도 id가 null인 한 줄이다. */
export function openingDaySidosQuery(input: DayInput & { readonly asOf: Temporal.Instant }): SQL {
  return sql`
    with day_sido as (
      select summary.region_sido_code_value_id as sido_id, count(*)::integer as count
      ${dayRounds(input)}
       group by summary.region_sido_code_value_id
    ), ${sidoShapeKeysCte("sido_shape", input.asOf.toString())}
    select day_sido.sido_id, day_sido.count, coalesce(sido_shape.shape_keys, '[]'::json) as shape_keys
      from day_sido
      left join sido_shape on sido_shape.from_code_value_id = day_sido.sido_id
     order by day_sido.count desc, day_sido.sido_id`;
}

/**
 * 공고마다 한 줄이다. 명단은 (개정본, 개찰 시각)으로 공고마다 한 번만 훑어 업체 수, 금액 글, 하한미달 수, 낙찰 줄의 이름과 금액을 함께 낸다. 개찰 시각
 * 등호가 있어야 연도 파티션을 실행 중에 잘라 낸다.
 */
export function openingDayRoundsQuery(input: DayInput & { readonly sidoCodeValueId: bigint | null }): SQL {
  const sidoFilter = input.sidoCodeValueId === null ? sql`` : sql`and summary.region_sido_code_value_id = ${input.sidoCodeValueId}::bigint`;
  return sql`
    with day_round as materialized (
      select summary.auction_attempt_id, summary.auction_revision_id, summary.opened_at, summary.organization_id, summary.item_label,
             summary.region_sido_code_value_id, summary.region_sigungu_code_value_id,
             summary.base_amount, summary.planned_amount, summary.day_floor_amount, summary.currency, summary.floor_rate,
             revision.display_bid_no, revision.title,
             revision.source_status = ${FAILED_STATUS_NAME}::text as source_failed,
             -- 줄 수 0은 "0곳이 넣었다"가 아니라 명단을 아직 못 받은 개정본이다. eaT는 개찰 전과 명단 공개 전에도 빈 명단을 보낸다(ADR 0041).
             coalesce(revision.roster_submission_count, 0) > 0 as roster_observed,
             -- 낙찰 결정은 개정본마다 많아야 하나다(unique 색인).
             (select award.award_decision_id from core.award_decision award
               where award.auction_revision_id = summary.auction_revision_id) as award_decision_id
      ${dayRounds(input)}
         ${sidoFilter}
    ), organization_label as materialized (
      -- 한 기관이 하루에 공고를 여럿 낸다. 이름은 기관마다 한 번만 찾는다.
      select day_organization.organization_id, ${organizationLabelSql(sql`day_organization.organization_id`)} as label
        from (select distinct day_round.organization_id from day_round) day_organization
    ), ${latestSoloBidCte(sql`select day_round.auction_attempt_id from day_round where day_round.award_decision_id is null`)}
    select day_round.auction_attempt_id, day_round.auction_revision_id, day_round.opened_at, day_round.organization_id,
           organization_label.label as organization_label, day_round.display_bid_no, day_round.title, day_round.item_label,
           day_round.region_sido_code_value_id, day_round.region_sigungu_code_value_id,
           day_round.base_amount::text as base_amount,
           day_round.planned_amount::text as planned_amount, day_round.currency, day_round.floor_rate::text as floor_rate,
           day_round.source_failed, day_round.roster_observed,
           roster.bidder_count, coalesce(roster.submitted_amount_deltas, '') as submitted_amount_deltas,
           case when day_round.day_floor_amount is null then null else roster.below_floor_count end as below_floor_count,
           roster.lowest_valid_rate::text as lowest_valid_rate, roster.valid_supplier_count, solo_bid.code as solo_bid_code,
           award.supplier_party_id as award_supplier_party_id, award.awarded_rate::text as award_rate,
           roster.award_name, roster.award_submitted_amount::text as award_submitted_amount
      from day_round
      left join organization_label on organization_label.organization_id = day_round.organization_id
      left join core.award_decision award on award.award_decision_id = day_round.award_decision_id
      left join latest_solo_bid solo_bid on solo_bid.auction_attempt_id = day_round.auction_attempt_id
      cross join lateral (
        select count(*)::integer as bidder_count,
               -- 낮은 순으로 놓고 앞 값과의 차이만 적는다. numeric 셈이라 원 아래 금액도 그대로다. 금액을 관측하지 못한 줄은 빠진다.
               string_agg(trim_scale(bid.effective_amount - bid.previous_amount)::text, ',' order by bid.effective_amount, bid.roster_ordinal)
                 filter (where bid.effective_amount is not null) as submitted_amount_deltas,
               -- 하한미달은 원 아래까지 센 하한 금액과 견준다(mart의 비교 권위, time-and-value-contracts).
               count(*) filter (where bid.effective_amount < day_round.day_floor_amount)::integer as below_floor_count,
               ${validBidColumns(sql`bid`, sql`day_round.floor_rate`)},
               max(bid.supplier_label) filter (where bid.roster_ordinal = award.awarded_roster_ordinal) as award_name,
               max(bid.effective_amount) filter (where bid.roster_ordinal = award.awarded_roster_ordinal) as award_submitted_amount
          from (
            select submission.roster_ordinal, submission.supplier_party_id, submission.supplier_label, submission.bid_rate,
                   submission.effective_amount,
                   coalesce(lag(submission.effective_amount) over (order by submission.effective_amount, submission.roster_ordinal), 0) as previous_amount
              from core.bid_submission submission
             where submission.auction_revision_id = day_round.auction_revision_id
               and submission.opened_at = day_round.opened_at
          ) bid
      ) roster
     order by day_round.opened_at, day_round.auction_attempt_id`;
}

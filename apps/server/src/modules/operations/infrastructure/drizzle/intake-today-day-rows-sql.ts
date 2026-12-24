/**
 * @module 책임: 오늘 수집이 "그 날 줄"(`day_row`)로 삼는 행의 원천과 참가제한지역 거름을 SQL CTE로 소유한다. 어떤 줄이 오늘 줄인가는 회차 붙이기·
 * 시도별 건수·쪽 읽기가 모두 기대는 하나의 정의라 한곳에 둔다.
 *
 * 참가제한지역 거름은 열린 공고 목록·지역 회차와 같은 판정 조각(`eligibility-area-sql.ts`)을 오늘 줄에 걸 뿐이다. 줄마다 개정본의 제한지역 줄을 기본 키
 * 앞머리(`auction_revision_id`)로 찾으며, 그 계획은 읽기 계획 검사(`read-plan.integration.test.ts`)의 거름 시나리오가 지킨다.
 */
import type { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { roundSummaryRelation } from "../../../../platform/database/round-summary/round-summary-relation";
import {
  eligibilityMatchedExpression,
  eligibilityObservedExpression,
  matchedEligibilityAreaCte,
} from "../../../procurement/infrastructure/drizzle/eligibility-area-sql";
import type { IntakeTodayScope } from "../../application/intake-today-reader";

function instant(value: Temporal.Instant): SQL {
  return sql`${value.toString()}::timestamptz`;
}

/**
 * 그 날 줄의 원천이다. 공고지역 시도·시군구(`sido_id`·`sigungu_id`)와, 참가제한지역을 읽는 개정본(`revision_id`)을 함께 낸다. 개정본은 갈래마다 다르다 — 새 공고는
 * 최신 관측의 공고 조건 개정본(`terms_revision_id`, 열린 공고 목록이 제한지역을 읽는 것과 같은 개정본)이고 결과는 회차 요약의 개정본
 * (`auction_revision_id`, 지역 회차 고르기가 읽는 것과 같다). 새 공고는 거름을 **최신 관측을 고른 뒤** 건다 — 앞 관측의 지역이 맞는다고 뒤
 * 관측이 달라진 공고를 남기면 화면이 본 값과 거름이 갈라진다.
 */
export function dayRowsSql(scope: IntakeTodayScope): SQL {
  const { from, until } = scope.window;
  if (scope.kind === "notices") {
    return sql`
      select distinct on (snapshot.auction_attempt_id)
             snapshot.auction_attempt_id, snapshot.first_visible_at as arrived_at, snapshot.region_sido_code_value_id as sido_id,
             snapshot.region_sigungu_code_value_id as sigungu_id, snapshot.terms_revision_id as revision_id,
             -- 최신 관측 행이다. 품목 원자 다리표와 찾기(제목·기관 이름·공고번호)가 이 행으로 붙는다(#1243).
             snapshot.open_auction_snapshot_id
        from mart.open_auction_snapshot snapshot
       where snapshot.build_id = ${scope.buildId}::bigint
         and snapshot.first_visible_at >= ${instant(from)} and snapshot.first_visible_at < ${instant(until)}
       order by snapshot.auction_attempt_id, snapshot.observed_at desc`;
  }
  return sql`
      select summary.auction_attempt_id, summary.result_visible_at as arrived_at, summary.region_sido_code_value_id as sido_id,
             summary.region_sigungu_code_value_id as sigungu_id, summary.auction_revision_id as revision_id, null::bigint as open_auction_snapshot_id
        from ${roundSummaryRelation(scope.rounds).rows} summary
       where summary.result_visible_at >= ${instant(from)} and summary.result_visible_at < ${instant(until)}
         and summary.quarantine_reason is null`;
}

/**
 * `day_row`를 세우는 CTE 조각이다. 참가제한지역 거름이 없으면 원천 그대로고, 있으면 제한지역을 관측했고 고른 코드와 겹치는 줄만 남긴다.
 * 거름 판정은 열린 공고 목록·지역 회차가 쓰는 `eligibility-area-sql.ts`의 같은 조각이다 — 규칙이 두 곳에 살면 화면마다 수가 갈라진다.
 *
 * 제한지역을 관측하지 못한 줄(`day_checked.eligibility_observed = false`)은 거름 밖이다. 열린 공고 목록(ADR 0048 결정 3)은 이런 줄을 목록에
 * 남기지만, 이 응답은 `내 지역의 공고 N건`을 세므로 내 지역이라고 단정할 수 없는 줄을 섞지 않고 `unobservedCount`로만 말한다(AGENTS 3).
 */
export function dayRowCtes(scope: IntakeTodayScope): SQL {
  const eligibility = scope.eligibilityAreaIds;
  if (eligibility === null) return sql`day_row as materialized (${dayRowsSql(scope)})`;
  return sql`
    ${matchedEligibilityAreaCte(eligibility)},
    day_all as materialized (${dayRowsSql(scope)}),
    day_checked as materialized (
      select day_all.*,
             ${eligibilityObservedExpression(sql`day_all.revision_id`)} as eligibility_observed,
             ${eligibilityMatchedExpression(sql`day_all.revision_id`)} as eligibility_matched
        from day_all
    ),
    day_row as materialized (
      select day_checked.auction_attempt_id, day_checked.arrived_at, day_checked.sido_id, day_checked.open_auction_snapshot_id
        from day_checked
       where day_checked.eligibility_matched
    )`;
}

/**
 * 거름 기준이다. 참가제한지역 거름이 없으면 null이다. `area_count`는 고른 id 중 참가제한지역 체계에 속해 실제로 쓰인 수이고,
 * `unobserved_count`는 그 날 줄 중 제한지역을 관측하지 못해 거름 밖에 둔 수다. `dayRowCtes`가 세운 CTE를 읽으므로 같은 쿼리 안에서만 쓴다.
 */
export function eligibilityJson(scope: IntakeTodayScope): SQL {
  if (scope.eligibilityAreaIds === null) return sql`null::json`;
  return sql`json_build_object(
              'area_count', (select count(*)::integer from matched_eligibility_area),
              'unobserved_count', (select count(*)::integer from day_checked where not day_checked.eligibility_observed))`;
}

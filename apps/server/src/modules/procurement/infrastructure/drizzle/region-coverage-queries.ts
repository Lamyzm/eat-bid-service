/**
 * @module 책임: 지역 선택 미리보기가 오늘 세 숫자와 과거 창 관측을 읽는 SQL을 소유한다.
 *
 * 오늘 숫자는 활성 스냅샷 build에서, 과거 창은 참가제한지역 회차 mart에서 온다. 두 출처를 한 조회로 합치지 않는
 * 이유는 build 하나가 성수기 하루를 담지 못하기 때문이다 — 스냅샷은 "지금 열린 것"이고 성수기는 이미
 * 마감된 날들이다(ADR 0034).
 */
import { sql, type SQL } from "drizzle-orm";
import type { Temporal } from "@eatbid/domain";

import { KST_TIME_ZONE } from "../../domain/kst-month";
import { ELIGIBILITY_ROUND } from "./drizzle-award-points-reader";
import { activeMartBuildId } from "./drizzle-mart-build-reader";
import {
  eligibilityMatchedExpression,
  eligibilityObservedExpression,
  matchedEligibilityAreaCte,
} from "./eligibility-area-sql";
import { OPEN_AUCTION_SNAPSHOT, openScopePredicate } from "./open-auction-queries";

function instantParameter(value: Temporal.Instant): string {
  return value.toString();
}

/**
 * 지금 열린 공고에 그 선택을 적용한 세 숫자다. "열림" 판정은 목록과 같아야 해서 같은 조건
 * (`closes_at is null or closes_at > asOf`)을 쓴다. 다른 필터는 걸지 않는다 — 분모가 "전국 몇 건"이어야
 * 화면이 "404건이 9건이 된다"고 말할 수 있다.
 */
export function coverageTodayQuery(input: {
  readonly asOf: Temporal.Instant;
  readonly codeValueIds: readonly bigint[];
}): SQL {
  const asOf = instantParameter(input.asOf);
  return sql`
    with ${matchedEligibilityAreaCte(input.codeValueIds)},
    snapshot as (
      select distinct on (snapshot.auction_attempt_id)
        snapshot.auction_attempt_id,
        snapshot.terms_revision_id,
        snapshot.closes_at,
        snapshot.source_status_label
      from mart.open_auction_snapshot snapshot
      where snapshot.build_id = ${activeMartBuildId(OPEN_AUCTION_SNAPSHOT)}
      order by snapshot.auction_attempt_id, snapshot.observed_at desc
    ),
    open_rows as (
      select snapshot.auction_attempt_id,
             ${eligibilityObservedExpression(sql`snapshot.terms_revision_id`)} as eligibility_observed,
             ${eligibilityMatchedExpression(sql`snapshot.terms_revision_id`)} as eligibility_matched
      from snapshot
      where ${openScopePredicate(sql`snapshot`, asOf)}
    )
    select count(*)::int as nationwide_count,
           count(*) filter (where open_rows.eligibility_matched)::int as matched_count,
           count(*) filter (where not open_rows.eligibility_observed)::int as unobserved_count
      from open_rows
  `;
}

/**
 * 과거 창의 하루별 마감 건수다.
 *
 * 왜 마감(`deadline_at`)인가: 사용자가 화면을 여는 날은 낼 것을 골라야 하는 날, 곧 마감이 몰린 날이다.
 * 공고일로 세면 같은 덩어리가 며칠 앞으로 밀려 사용자의 달력과 어긋난다. 실측에서 김해 기준 하루 최대
 * 117건이 2026-06-22 마감에 몰렸다.
 *
 * 어디서 세나(#1014, ADR 0125): 활성 참가제한지역 회차 mart(`eligibility_round`)에서 고른 지역의 줄만 색인으로 읽어
 * 공고 단위로 센다. core에서 세면 90일 창 개정본(운영 약 137만 행)에서 공고마다 최신을 골라야 해 요청 하나가 1~2초였다.
 * mart는 최신 개정본 기준이고 하루 네 번 다시 만든다 — 지난 창의 하루별 분포라 몇 시간 늦어도 판단이 바뀌지 않는다.
 * 배포 직후 마감 열 없이 만든 build를 위한 core 갈래는 걷었다: 한 문장에 두 갈래를 두면 계획기가 쓰지 않는 core 갈래의
 * 읽는 행까지 세어 예산 검사가 시각에 따라 문턱 위아래로 흔들렸다(#1014 후속). 마감 열이 빈 build면 창이 비어 보이고
 * 다음 build에서 채워진다.
 *
 * 하루의 경계는 KST다. 그 시간대 이름의 선언은 `domain/kst-month.ts` 하나이며 여기서 다시 적지 않는다.
 */
export function coverageWindowQuery(input: {
  readonly asOf: Temporal.Instant;
  readonly windowStart: Temporal.Instant;
  readonly codeValueIds: readonly bigint[];
}): SQL {
  const windowStart = instantParameter(input.windowStart);
  const windowEnd = instantParameter(input.asOf);
  return sql`
    with ${matchedEligibilityAreaCte(input.codeValueIds)},
    matched as (
      select distinct round.auction_attempt_id, round.deadline_at
        from mart.eligibility_round round
       where round.build_id = ${activeMartBuildId(ELIGIBILITY_ROUND)}
         and round.eligibility_area_code_value_id = any(array(select code_value_id from matched_eligibility_area))
         and round.deadline_at >= ${windowStart}::timestamptz
         and round.deadline_at < ${windowEnd}::timestamptz
    ),
    by_day as (
      select (matched.deadline_at at time zone ${KST_TIME_ZONE})::date as day, count(*)::int as day_count
        from matched
       group by 1
    )
    select (select count(*)::int from by_day) as days_with_auctions,
           (select percentile_disc(0.5) within group (order by by_day.day_count) from by_day)::int as median_day_count,
           (select to_char(by_day.day, 'YYYY-MM-DD') from by_day order by by_day.day_count desc, by_day.day desc limit 1)
             as peak_date,
           (select max(by_day.day_count)::int from by_day) as peak_count
  `;
}

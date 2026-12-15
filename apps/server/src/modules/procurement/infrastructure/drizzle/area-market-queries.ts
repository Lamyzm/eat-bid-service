/**
 * @module 책임: 심화 분석 지역 하나의 SQL — 그 지역 회차 줄(기간·조건)에서 요약·조건 칸·분포·달·학교·낙찰 업체·내 투찰을 정확히 세는 문장과
 * 그 문장들이 함께 쓰는 가운데값·조건 술어 — 을 소유한다.
 *
 * 가운데값은 dataplane 지역 요약(`eligibility_round_summary.py` `_exact_median`)과 같은 식이다. `percentile_cont`는 double로 계산해 소수 넷째
 * 자리 값 둘의 평균이 이진 근사가 되므로, 아래·위 가운데를 `percentile_disc`로 뽑아 numeric으로 평균하고 요약 표 열과 같은 자릿수로 반올림한다
 * — 조건 없는 지역 상세 숫자가 미리 센 요약(전국·내 지역 첫 화면)과 끝자리까지 같다.
 */
import { sql, type SQL } from "drizzle-orm";

import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import { UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";
import { AREA_BASE_AMOUNT_BANDS } from "../../application/area-market-figure";
import type { AreaConditions, AreaScope } from "../../application/area-market-reader";
import type { PercentagePointDifference } from "../../domain/percentage-point-difference";
import { boundsCte, inPeriod } from "./drizzle-award-points-reader";
import { organizationLabelSql, supplierPartyLabelSql } from "./organization-label-sql";

export type ConditionAxis = "award-method" | "floor-rate" | "item" | "base-amount";

export const AWARDED = sql`round_row.result = 'awarded'`;

/** 축 하나의 거름이다. 하한율·기초금액·품목을 관측하지 못한 회차는 켠 거름에 걸리지 않는다(추측해 넣지 않음, AGENTS 3). */
export function conditionPredicate(conditions: AreaConditions, except: ConditionAxis | null = null): SQL {
  const parts: SQL[] = [sql`true`];
  if (conditions.awardMethodId !== null && except !== "award-method") {
    parts.push(sql`round_row.award_method_code_value_id = ${conditions.awardMethodId}`);
  }
  if (conditions.floorRate !== null && except !== "floor-rate") parts.push(sql`round_row.floor_rate = ${conditions.floorRate}::numeric`);
  if (conditions.itemId !== null && except !== "item") parts.push(sql`round_row.item_class_code_value_id = ${conditions.itemId}`);
  if (conditions.baseAmountBand !== null && except !== "base-amount") {
    const { min, max } = conditions.baseAmountBand;
    parts.push(sql`round_row.base_amount >= ${min.amount}::numeric`);
    if (max !== null) parts.push(sql`round_row.base_amount < ${max.amount}::numeric`);
  }
  return sql.join(parts, sql` and `);
}

/** 기초금액 칸 이름이다. 경계는 application 상수 하나에서 온다. 금액을 모르는 회차는 null이다. */
function baseAmountBandExpression(): SQL {
  const cases = AREA_BASE_AMOUNT_BANDS.map((bounds) => bounds.max === null
    ? sql`when round_row.base_amount >= ${bounds.min.amount}::numeric then ${bounds.band}`
    : sql`when round_row.base_amount >= ${bounds.min.amount}::numeric and round_row.base_amount < ${bounds.max.amount}::numeric then ${bounds.band}`);
  return sql`case ${sql.join(cases, sql` `)} end`;
}

/** 정수·고정 소수점 열의 정확한 가운데값을 그 열 자릿수로 반올림한 글이다. 표본이 없으면 null이다. */
export function exactMedian(column: SQL, condition: SQL, scale: number): SQL {
  return sql`round((percentile_disc(0.5) within group (order by ${column}) filter (where ${condition})
    - percentile_disc(0.5) within group (order by -${column}) filter (where ${condition}))::numeric / 2, ${sql.raw(String(scale))})::text`;
}

export const PP_SAMPLE = sql`${AWARDED} and round_row.above_floor_pp is not null`;
export const PARTICIPANT_SAMPLE = sql`${AWARDED} and round_row.participant_count is not null`;

/**
 * 지역 하나·build 하나의 12달 회차 줄이다(mart 줄이 이미 12달까지만이다). 고른 기간과 조건은 문장마다 건다 — 조건 칸은 축 하나를 뺀 수를
 * 세야 해서다. 술어는 시각으로 걸어 지역 색인 `(build_id, eligibility_area_code_value_id, opened_at desc)` 범위 스캔을 쓴다.
 */
function areaRowsCte(scope: AreaScope): SQL {
  return sql`
    ${boundsCte(scope.build.lineage.buildId)},
    area_rows as materialized (
      select round_row.*
        from bounds
        join mart.eligibility_round round_row
          on round_row.build_id = ${scope.build.lineage.buildId}
         and round_row.eligibility_area_code_value_id = ${scope.area.area.codeValueId}
         and ${inPeriod("12m")}
    )`;
}

/** `area_rows`를 다시 `round_row`로 읽는다. 기간·조건 술어가 모두 그 별칭을 쓴다. */
function chosenRows(scope: AreaScope): SQL {
  return sql`area_rows round_row cross join bounds where ${inPeriod(scope.period)} and ${conditionPredicate(scope.conditions)}`;
}

export function areaNumbersQuery(scope: AreaScope): SQL {
  const sidoId = scope.area.sido?.codeValueId ?? null;
  const withWholeSido = sidoId === null
    ? sql`round_row.whole_sido`
    : sql`(round_row.whole_sido or exists (
        select 1 from mart.eligibility_round whole
         where whole.build_id = ${scope.build.lineage.buildId}
           and whole.auction_attempt_id = round_row.auction_attempt_id
           and whole.eligibility_area_code_value_id = ${sidoId}))`;
  return sql`
    with ${areaRowsCte(scope)}
    select count(*)::integer as auction_count,
           count(distinct round_row.organization_id)::integer as organization_count,
           count(*) filter (where ${PP_SAMPLE})::integer as pp_count,
           ${exactMedian(sql`round_row.above_floor_pp`, PP_SAMPLE, 4)} as pp_median,
           count(*) filter (where ${PARTICIPANT_SAMPLE})::integer as participant_sample,
           ${exactMedian(sql`round_row.participant_count`, PARTICIPANT_SAMPLE, 1)} as participant_median,
           coalesce(sum(round_row.bid_count) filter (where round_row.below_floor_bid_count is not null), 0)::integer as bid_count,
           coalesce(sum(round_row.below_floor_bid_count), 0)::integer as below_floor_bid_count,
           count(*) filter (where round_row.below_floor_bid_count is not null)::integer as below_floor_rounds,
           count(*) filter (where round_row.joint_area)::integer as joint_area_count,
           count(*) filter (where ${withWholeSido})::integer as with_whole_sido_count
      from ${chosenRows(scope)}`;
}

export function codeLabel(codeValueId: SQL): SQL {
  return sql`(select observation.label from core.code_label_observation observation
               where observation.code_value_id = ${codeValueId}
               order by observation.observed_at desc, observation.code_label_observation_id desc
               limit 1)`;
}

/**
 * 축마다 값별로 "그 축만 그 값으로 바꾸면 남는 수"를 센다. 고른 기간의 줄을 그 축의 값으로 묶고 다른 축 조건만 건 수를 센다 — 값 목록은
 * 기간 안에 한 번이라도 나온 값이라 지금 조건에서 0건인 칸도 남는다(누르면 0건이 되는 칸은 화면이 막는다, 08 §8.6). 축 키가 null인 묶음은
 * 칸이 아니고 "축을 뺀 수"의 합에만 든다. 기간 칸은 조건을 모두 건 수다.
 */
export function areaFacetCountsQuery(scope: AreaScope): SQL {
  const axis = (name: string, key: SQL, except: ConditionAxis) => sql`
    select ${name}::text as axis, (${key})::text as key,
           count(*) filter (where ${inPeriod(scope.period)} and ${conditionPredicate(scope.conditions, except)})::integer as count
      from area_rows round_row cross join bounds
     where ${inPeriod(scope.period)}
     group by 2`;
  const all = conditionPredicate(scope.conditions);
  return sql`
    with ${areaRowsCte(scope)},
    counted as (
      ${axis("award-method", sql`round_row.award_method_code_value_id`, "award-method")}
      union all ${axis("floor-rate", sql`round_row.floor_rate`, "floor-rate")}
      union all ${axis("item", sql`round_row.item_class_code_value_id`, "item")}
      union all ${axis("base-amount", baseAmountBandExpression(), "base-amount")}
      union all
      select 'period'::text, '12m'::text, count(*) filter (where ${inPeriod("12m")} and ${all})::integer
        from area_rows round_row cross join bounds
      union all
      select 'period'::text, '6m'::text, count(*) filter (where ${inPeriod("6m")} and ${all})::integer
        from area_rows round_row cross join bounds
    )
    select counted.axis, counted.key, counted.count,
           case when counted.axis in ('award-method', 'item') and counted.key is not null
                then ${codeLabel(sql`counted.key::bigint`)} end as label
      from counted
     order by counted.axis, counted.count desc, counted.key`;
}

/**
 * 하한선과의 차를 아는 낙찰 회차를 경계 배열로 센다. `width_bucket`은 경계 이하인 경계 수를 돌려주므로 0은 첫 경계 아래, 경계 수와 같으면 끝
 * 경계 이상이다. 달은 기간의 첫 달부터 끝 달까지 빈 달도 0으로 낸다.
 */
export function areaDistributionQuery(scope: AreaScope, edges: readonly PercentagePointDifference[]): SQL {
  const from = scope.period === "12m" ? sql`bounds.from_12m` : sql`bounds.from_6m`;
  return sql`
    with ${areaRowsCte(scope)},
    chosen as (select round_row.* from ${chosenRows(scope)}),
    bins as (
      select width_bucket(round_row.above_floor_pp, ${`{${edges.join(",")}}`}::numeric[]) as bucket, count(*)::integer as count
        from chosen round_row
       where ${PP_SAMPLE}
       group by 1
    ),
    months as (
      select to_char(month_start, 'YYYY-MM') as month
        from bounds, generate_series(date_trunc('month', ${from}), date_trunc('month', bounds.through), interval '1 month') as month_start
    ),
    by_month as (
      select months.month,
             count(round_row.auction_attempt_id)::integer as auction_count,
             count(*) filter (where ${PP_SAMPLE})::integer as pp_count,
             ${exactMedian(sql`round_row.above_floor_pp`, PP_SAMPLE, 4)} as pp_median
        from months
        left join chosen round_row on to_char(round_row.opened_at at time zone 'Asia/Seoul', 'YYYY-MM') = months.month
       group by months.month
    )
    select 'bin'::text as kind, bucket::text as key, count, null::integer as pp_count, null::text as pp_median from bins
    union all
    select 'month'::text, month, auction_count, pp_count, pp_median from by_month
    order by 1, 2`;
}

export function areaOrganizationsQuery(scope: AreaScope, limit: number): SQL {
  return sql`
    with ${areaRowsCte(scope)},
    ranked as (
      select round_row.organization_id,
             count(*)::integer as auction_count,
             count(*) filter (where ${AWARDED})::integer as awarded_count,
             max(round_row.opened_at) as last_opened_at
        from ${chosenRows(scope)}
       group by round_row.organization_id
       order by auction_count desc, last_opened_at desc, round_row.organization_id
       limit ${limit}
    )
    select ranked.organization_id::text, ranked.auction_count, ranked.awarded_count,
           to_char(ranked.last_opened_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as last_opened_at,
           ${organizationLabelSql(sql`ranked.organization_id`)} as label
      from ranked
     order by ranked.auction_count desc, ranked.last_opened_at desc, ranked.organization_id`;
}

export function areaWinnersQuery(scope: AreaScope, limit: number): SQL {
  return sql`
    with ${areaRowsCte(scope)},
    ranked as (
      select round_row.winner_supplier_party_id as supplier_party_id,
             count(*)::integer as won_count,
             max(round_row.opened_at) as last_won_at
        from ${chosenRows(scope)}
         and ${AWARDED} and round_row.winner_supplier_party_id is not null
       group by round_row.winner_supplier_party_id
       order by won_count desc, last_won_at desc, round_row.winner_supplier_party_id
       limit ${limit}
    )
    select ranked.supplier_party_id::text, ranked.won_count,
           to_char(ranked.last_won_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as last_won_at,
           ${supplierPartyLabelSql(sql`ranked.supplier_party_id`)} as label
      from ranked
     order by ranked.won_count desc, ranked.last_won_at desc, ranked.supplier_party_id`;
}

/**
 * 내 업체들이 이 지역·기간·조건 공고에 넣은 투찰이다. 업체·공고마다 순위가 가장 좋은 한 줄이고, 그 공고의 최신 개정본(회차 mart 명단과 같은
 * 개정본) 명단에 있는 투찰만 센다. 하한선과의 차는 mart와 같은 식(투찰률을 예정가격÷기초금액으로 기초금액 축에 옮겨 소수 넷째 자리로
 * 반올림한 값 − 같은 식의 하한선)이고, 그 공고의 차를 mart가 셀 수 없었으면(옮길 수 없는 공고) null이다.
 */
export function areaPartyBidsQuery(scope: AreaScope, supplierPartyIds: readonly bigint[], limit: number): SQL {
  return sql`
    with ${areaRowsCte(scope)},
    chosen as (select round_row.* from ${chosenRows(scope)}),
    -- 내 업체 투찰을 (업체, 개찰 시각) 색인으로 먼저 고른다. 지역 회차 전부의 개정본을 읽으면 큰 지역(서울/전체 1만 8천 회차)에서
    -- 개정본 18만 줄을 디스크에서 정렬했다(2026-12-16 운영 build 5284 EXPLAIN). 최신 개정본은 줄마다 "더 새 개정본이 없음"으로
    -- 가린다 — 공고별 최신을 따로 모아 다시 잇던 꼴은 행 추정이 틀려 공고 수 × 투찰 수 반복이 됐다.
    own as (
      select submission.supplier_party_id, submission.rank, submission.bid_submission_id,
             chosen.auction_attempt_id, chosen.opened_at, chosen.winner_supplier_party_id,
             case when chosen.above_floor_pp is not null and revision.base_amount > 0
                  then round(submission.bid_rate * revision.planned_amount / revision.base_amount, 4)
                       - round(revision.floor_rate * revision.planned_amount / revision.base_amount, 4)
             end as above_floor_pp
        from bounds
        join core.bid_submission submission
          on submission.supplier_party_id = any(${bigintArrayLiteral(supplierPartyIds)}::bigint[])
         and submission.opened_at >= bounds.from_12m_at
         and submission.opened_at < bounds.through_end_at
        join chosen
          on chosen.auction_attempt_id = submission.auction_attempt_id
         and chosen.opened_at = submission.opened_at
        join core.auction_revision revision on revision.auction_revision_id = submission.auction_revision_id
       where not exists (
         select 1 from core.auction_revision newer
          where newer.auction_attempt_id = revision.auction_attempt_id
            and (newer.observation_id, newer.auction_revision_id) > (revision.observation_id, revision.auction_revision_id))
    ),
    mine as (
      select distinct on (own.supplier_party_id, own.auction_attempt_id)
             own.supplier_party_id, own.auction_attempt_id, own.opened_at, own.above_floor_pp,
             own.winner_supplier_party_id = own.supplier_party_id as won
        from own
       order by own.supplier_party_id, own.auction_attempt_id, own.rank asc nulls last, own.bid_submission_id
    )
    select mine.supplier_party_id::text, mine.auction_attempt_id::text,
           to_char(mine.opened_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as opened_at,
           mine.above_floor_pp::text, coalesce(mine.won, false) as won
      from mine
     order by mine.opened_at desc, mine.auction_attempt_id desc, mine.supplier_party_id
     limit ${limit}`;
}


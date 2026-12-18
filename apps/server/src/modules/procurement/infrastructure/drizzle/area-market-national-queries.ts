/**
 * @module 책임: 심화 분석의 여러 지역을 한 번에 읽는 SQL — 전국 지역·시도 숫자, 참가제한지역 체계 목록과 도형 매핑, 지역 참조, 고정 기간 요약,
 * 지금 열린 공고 수 — 을 소유한다.
 *
 * 지역 하나의 회차 줄을 읽는 문장(`area-market-queries.ts`)과 나눈 까닭은 읽는 범위가 달라서다. 여기 문장은 build 전체나 체계 전체를 보고
 * 지역 색인 범위 스캔을 쓰지 않는다. 가운데값·조건 술어는 그 파일의 것을 그대로 써 같은 지역 숫자가 두 경로에서 갈리지 않는다.
 */
import { CODE_SCHEME_NAMES } from "@eatbid/contracts";
import { sql, type SQL } from "drizzle-orm";

import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import type { AreaConditions, AreaPeriod } from "../../application/area-market-reader";
import { AWARDED, codeLabel, conditionPredicate, exactMedian, PARTICIPANT_SAMPLE, PP_SAMPLE } from "./area-market-queries";
import { boundsCte, inPeriod } from "./drizzle-award-points-reader";
import { activeMartBuildId } from "./drizzle-mart-build-reader";
import { ELIGIBILITY_AREA_ROLE } from "./eligibility-area-sql";
import { OPEN_AUCTION_SNAPSHOT, openScopePredicate } from "./open-auction-queries";

/** 시도 지도 도형 체계다. `packages/db` 시드 `SIDO_SHAPE_SCHEME`과 같은 글이다(ADR 0121 결정 3). */
export const SIDO_SHAPE_SCHEME = "svg-maps:south-korea-sido";

/**
 * 전국 줄이다. 지역 줄은 지역마다, 시도 줄은 시도 접두사(이 체계의 소스 형식 사실 `앞 두 자리`)마다 공고를 한 번씩 센다 — 한 공고가 시도 안
 * 여러 코드에 열려도 시도 숫자는 한 번이다. 시도 줄은 같은 체계의 `전체` 코드 id로 돌려준다. build 전체를 읽으므로 기간·조건만 건다.
 * 낙찰 공고 수(`awarded_count`)와 시도 낙찰 값 가운데는 같은 줄에서 함께 센다(#1108) — 낙찰 값은 회차 하나의 값이라 시도 안 여러 코드에
 * 열린 공고도 한 번만 든다.
 */
export function nationalAreasQuery(buildId: bigint, period: AreaPeriod, conditions: AreaConditions): SQL {
  return sql`
    with ${boundsCte(buildId)},
    national_rows as materialized (
      select round_row.eligibility_area_code_value_id as area_id, round_row.auction_attempt_id, round_row.result,
             round_row.above_floor_pp, round_row.participant_count, left(code.code, 2) as prefix, code.code_scheme_id
        from bounds
        join mart.eligibility_round round_row on round_row.build_id = ${buildId} and ${inPeriod(period)}
        join core.code_value code on code.code_value_id = round_row.eligibility_area_code_value_id
       where ${conditionPredicate(conditions)}
    ),
    sido_rows as (
      select distinct on (national_rows.prefix, national_rows.auction_attempt_id) national_rows.*
        from national_rows
       order by national_rows.prefix, national_rows.auction_attempt_id
    )
    select 'area'::text as kind, round_row.area_id::text as key, count(*)::integer as auction_count,
           count(*) filter (where ${PP_SAMPLE})::integer as pp_count,
           ${exactMedian(sql`round_row.above_floor_pp`, PP_SAMPLE, 4)} as pp_median,
           count(*) filter (where ${PARTICIPANT_SAMPLE})::integer as participant_sample,
           ${exactMedian(sql`round_row.participant_count`, PARTICIPANT_SAMPLE, 1)} as participant_median,
           count(*) filter (where ${AWARDED})::integer as awarded_count
      from national_rows round_row
     group by round_row.area_id
    union all
    select 'sido'::text, whole.code_value_id::text, count(*)::integer,
           count(*) filter (where ${PP_SAMPLE})::integer,
           ${exactMedian(sql`round_row.above_floor_pp`, PP_SAMPLE, 4)},
           count(*) filter (where ${PARTICIPANT_SAMPLE})::integer,
           ${exactMedian(sql`round_row.participant_count`, PARTICIPANT_SAMPLE, 1)},
           count(*) filter (where ${AWARDED})::integer
      from sido_rows round_row
      join core.code_value whole on whole.code_scheme_id = round_row.code_scheme_id and whole.code = round_row.prefix || '000'
     group by whole.code_value_id
    union all
    select 'total'::text, null, count(distinct round_row.auction_attempt_id)::integer, null, null, null, null,
           count(distinct round_row.auction_attempt_id) filter (where ${AWARDED})::integer
      from national_rows round_row`;
}

/**
 * 참가제한지역 체계 전체 코드다. 시도 `전체` 코드(앞 두 자리 + `000`)마다 build 기준 시각에 유효한 검토된 도형 매핑을 싣는다 — 도형 대응은
 * `core.code_mapping`만 소유하고 여기서 지어내지 않는다(ADR 0121 결정 3, AGENTS 6).
 */
export function areaCatalogQuery(asOf: string): SQL {
  // 도형 매핑은 시도마다 부분질의로 찾지 않고 한 번 모아 붙인다. 부분질의는 지역 코드(약 1,800)마다 매핑 표를 훑는 계획으로 읽혀
  // operation 성능 검사의 추정 행을 부풀리고, 모아 붙여도 결과는 같다(#1012, ADR 0125).
  return sql`
    with shape as (
      select mapping.from_code_value_id, json_agg(shape.code order by shape.code) as shape_keys
        from core.code_mapping mapping
        join core.code_value shape on shape.code_value_id = mapping.to_code_value_id
        join core.code_scheme shape_scheme on shape_scheme.code_scheme_id = shape.code_scheme_id
       where shape_scheme.namespace = ${SIDO_SHAPE_SCHEME}
         and mapping.status = 'reviewed'
         and mapping.relation in ('exact', 'overlaps')
         and (mapping.valid_from is null or mapping.valid_from <= ${asOf}::timestamptz)
         and (mapping.valid_to is null or mapping.valid_to > ${asOf}::timestamptz)
       group by mapping.from_code_value_id
    )
    select code.code_value_id::text, code.code, scheme.namespace as scheme, left(code.code, 2) as prefix,
           code.code = left(code.code, 2) || '000' as whole,
           ${codeLabel(sql`code.code_value_id`)} as label,
           case when code.code = left(code.code, 2) || '000' then coalesce(shape.shape_keys, '[]'::json) end as shape_keys
      from core.code_value code
      join core.code_scheme scheme on scheme.code_scheme_id = code.code_scheme_id
      left join shape on shape.from_code_value_id = code.code_value_id
     where scheme.namespace = ${CODE_SCHEME_NAMES.eligibilityArea}
     order by code.code`;
}

/** 지역 참조다. 체계를 함께 걸어 다른 체계의 id를 지역으로 받지 않는다(AGENTS 6). 시도 `전체` 코드는 같은 체계에서 찾는다. */
export function areaReferencesQuery(areaIds: readonly bigint[]): SQL {
  return sql`
    select code.code_value_id::text, code.code, scheme.namespace as scheme, ${codeLabel(sql`code.code_value_id`)} as label,
           whole.code_value_id::text as sido_id, whole.code as sido_code, ${codeLabel(sql`whole.code_value_id`)} as sido_label
      from core.code_value code
      join core.code_scheme scheme on scheme.code_scheme_id = code.code_scheme_id
       and scheme.namespace = ${CODE_SCHEME_NAMES.eligibilityArea}
      left join core.code_value whole on whole.code_scheme_id = code.code_scheme_id and whole.code = left(code.code, 2) || '000'
     where code.code_value_id = any(${bigintArrayLiteral(areaIds)}::bigint[])`;
}

export function areaPeriodSummariesQuery(buildId: bigint, period: AreaPeriod, areaIds: readonly bigint[]): SQL {
  return sql`
    select summary.eligibility_area_code_value_id::text as area_id, summary.round_count as auction_count,
           count(round_row.auction_attempt_id)::integer as pp_count, summary.above_floor_pp_median::text as pp_median
      from mart.eligibility_area_period_summary summary
      join mart.build build on build.build_id = summary.build_id
      left join mart.eligibility_round round_row
        on round_row.build_id = summary.build_id
       and round_row.eligibility_area_code_value_id = summary.eligibility_area_code_value_id
       and ${PP_SAMPLE}
       and round_row.opened_at >= summary.period_from_kst::timestamp at time zone 'Asia/Seoul'
       and round_row.opened_at < (summary.period_through_kst + 1)::timestamp at time zone 'Asia/Seoul'
     where summary.build_id = ${buildId}
       and summary.period = ${period}
       and summary.eligibility_area_code_value_id = any(${bigintArrayLiteral(areaIds)}::bigint[])
     group by summary.eligibility_area_code_value_id, summary.round_count, summary.above_floor_pp_median`;
}

/**
 * 지금 열린 공고 수를 (지역, 기관)마다 센다. 열림은 넣을 공고 목록과 같은 정의이고 지역은 그 관측의 공고 조건 개정본에 붙은 코드 정확 일치다
 * (`area-explore-queries.ts`의 지역 열린 공고와 같은 규칙, 하한율은 가리지 않는다).
 */
export function areaOpenCountsQuery(areaIds: readonly bigint[], asOf: string): SQL {
  return sql`
    with snapshot as (
      select distinct on (snapshot.auction_attempt_id)
             snapshot.auction_attempt_id, snapshot.organization_id, snapshot.closes_at, snapshot.terms_revision_id,
             snapshot.source_status_label
        from mart.open_auction_snapshot snapshot
       where snapshot.build_id = ${activeMartBuildId(OPEN_AUCTION_SNAPSHOT)}
       order by snapshot.auction_attempt_id, snapshot.observed_at desc
    )
    select link.code_value_id::text as area_id, snapshot.organization_id::text, count(*)::integer as count
      from snapshot
      join core.auction_revision_code_value link
        on link.auction_revision_id = snapshot.terms_revision_id
       and link.role = ${ELIGIBILITY_AREA_ROLE}
       and link.code_value_id = any(${bigintArrayLiteral(areaIds)}::bigint[])
     where snapshot.organization_id is not null
       and ${openScopePredicate(sql`snapshot`, asOf)}
     group by link.code_value_id, snapshot.organization_id`;
}

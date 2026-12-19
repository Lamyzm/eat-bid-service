/**
 * @module 책임: 공고 지도 칸 지도의 SQL — 활성 참가제한지역 mart build의 지난 30일 낙찰 숫자(코드마다·시도 묶음마다·전체)와 참가제한지역 코드마다
 * 칸 배치 — 을 소유한다.
 *
 * 낙찰 술어·가운데값·표본 술어는 심화 분석(`area-market-queries.ts`)의 것을 그대로 써 같은 지역의 숫자 규칙이 두 화면에서 갈리지 않는다.
 * 기간 경계는 심화 분석 `boundsCte`에 더하지 않고 여기 둔다 — 그 CTE는 여러 문장이 `bounds.*` 열 이름으로 읽어 열을 더하면 그 문장들이
 * 함께 바뀐다.
 */
import { CODE_SCHEME_NAMES } from "@eatbid/contracts";
import { sql, type SQL } from "drizzle-orm";

import { AWARDED, codeLabel, exactMedian, PARTICIPANT_SAMPLE, PP_SAMPLE } from "./area-market-queries";

/** 기간 길이(일, 양끝 포함)다. build 기준 시각의 KST 날짜가 마지막 날이다. */
export const AREA_TILE_PERIOD_DAYS = 30;

/**
 * 지난 30일 낙찰 공고 숫자다. 줄은 셋 꼴이다.
 * - `area`: 코드마다 그 코드를 포함한 낙찰 공고(코드 줄 하나가 공고 하나다 — mart가 (공고, 코드)마다 한 줄이다).
 * - `sido`: 시도 접두사(앞 두 자리)마다 시도 안 어느 코드든 포함한 낙찰 공고를 한 번씩. 같은 체계의 `전체` 코드 id로 돌려준다.
 * - `total`: 기간 안 낙찰 공고 수와 기간 날짜. build가 없으면(회수) 이 줄이 없다.
 * 낙찰 공고만 세므로 공고 수·가운데값 표본 모두 같은 낙찰 공고 모음에서 나온다.
 */
export function areaTileRecentQuery(buildId: bigint): SQL {
  return sql`
    with dates as (
      select (build.as_of at time zone 'Asia/Seoul')::date as through
        from mart.build build
       where build.build_id = ${buildId}
    ),
    bounds as (
      select dates.through - ${AREA_TILE_PERIOD_DAYS - 1}::integer as from_kst, dates.through,
             (dates.through - ${AREA_TILE_PERIOD_DAYS - 1}::integer)::timestamp at time zone 'Asia/Seoul' as from_at,
             (dates.through + 1)::timestamp at time zone 'Asia/Seoul' as through_end_at
        from dates
    ),
    recent_rows as materialized (
      select round_row.eligibility_area_code_value_id as area_id, round_row.auction_attempt_id, round_row.result,
             round_row.above_floor_pp, round_row.participant_count, left(code.code, 2) as prefix, code.code_scheme_id
        from bounds
        join mart.eligibility_round round_row
          on round_row.build_id = ${buildId}
         and round_row.opened_at >= bounds.from_at and round_row.opened_at < bounds.through_end_at
        join core.code_value code on code.code_value_id = round_row.eligibility_area_code_value_id
       where ${AWARDED}
    ),
    sido_rows as (
      select distinct on (recent_rows.prefix, recent_rows.auction_attempt_id) recent_rows.*
        from recent_rows
       order by recent_rows.prefix, recent_rows.auction_attempt_id
    )
    select 'area'::text as kind, round_row.area_id::text as key, count(*)::integer as awarded_count,
           count(*) filter (where ${PP_SAMPLE})::integer as pp_count,
           ${exactMedian(sql`round_row.above_floor_pp`, PP_SAMPLE, 4)} as pp_median,
           count(*) filter (where ${PARTICIPANT_SAMPLE})::integer as participant_sample,
           ${exactMedian(sql`round_row.participant_count`, PARTICIPANT_SAMPLE, 1)} as participant_median,
           null::text as from_kst, null::text as through_kst
      from recent_rows round_row
     group by round_row.area_id
    union all
    select 'sido'::text, whole.code_value_id::text, count(*)::integer,
           count(*) filter (where ${PP_SAMPLE})::integer,
           ${exactMedian(sql`round_row.above_floor_pp`, PP_SAMPLE, 4)},
           count(*) filter (where ${PARTICIPANT_SAMPLE})::integer,
           ${exactMedian(sql`round_row.participant_count`, PARTICIPANT_SAMPLE, 1)},
           null::text, null::text
      from sido_rows round_row
      join core.code_value whole on whole.code_scheme_id = round_row.code_scheme_id and whole.code = round_row.prefix || '000'
     group by whole.code_value_id
    union all
    select 'total'::text, null, count(distinct round_row.auction_attempt_id)::integer, null, null, null, null,
           to_char(bounds.from_kst, 'YYYY-MM-DD'), to_char(bounds.through, 'YYYY-MM-DD')
      from bounds
      left join recent_rows round_row on true
     group by bounds.from_kst, bounds.through`;
}

/**
 * 참가제한지역 체계 전체 코드와 그 칸 배치다. 배치는 `core.code_value_tile`만 소유하고 여기서 지어내지 않는다(ADR 0127). 체계를 함께 걸어
 * 다른 체계 코드의 칸을 받지 않는다(AGENTS 6). 칸은 코드마다 json 배열로 모아 코드 하나가 한 줄이다.
 */
export function areaTileCodesQuery(): SQL {
  return sql`
    with placed as (
      select tile.code_value_id,
             json_agg(json_build_object('layout', tile.layout, 'row', tile.tile_row, 'column', tile.tile_column)
                      order by tile.layout) as placements
        from core.code_value_tile tile
       group by tile.code_value_id
    )
    select code.code_value_id::text, code.code, scheme.namespace as scheme,
           code.code = left(code.code, 2) || '000' as whole,
           ${codeLabel(sql`code.code_value_id`)} as label,
           coalesce(placed.placements, '[]'::json) as placements
      from core.code_value code
      join core.code_scheme scheme on scheme.code_scheme_id = code.code_scheme_id
      left join placed on placed.code_value_id = code.code_value_id
     where scheme.namespace = ${CODE_SCHEME_NAMES.eligibilityArea}
     order by code.code`;
}

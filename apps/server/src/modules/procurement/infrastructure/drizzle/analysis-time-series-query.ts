/**
 * @module 책임: 분석 시간축 조회의 실제 점·겹쳐 찍은 기관·밀도 칸·교집합·보유율·제외 SQL을 소유한다. 코호트 술어는 분석 조회들이 함께 쓰는
 * `analysis-cohort-predicate`가 소유한다.
 */
import { sql, type SQL } from "drizzle-orm";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import type {
  AnalysisCohortQuery,
  AnalysisTimeSeriesQuery,
} from "../../application/analysis-time-series-reader";
import { KST_TIME_ZONE } from "../../domain/kst-month";
import { activeMartBuildId, ORG_ROUND_SUMMARY, worstCoverageOrder } from "./drizzle-mart-build-reader";
import {
  analysisBasePredicate,
  analysisComparisonPredicate,
  analysisTargetPredicate,
  dateColumn,
} from "../../analysis/infrastructure/drizzle/analysis-cohort-predicate";

/** 밀도 칸 상한이다. 계약의 32,768을 넘기지 않으며 넘으면 잘렸다고 말한다. */
export const DENSITY_CELL_LIMIT = 32_768;

const ACTIVE_BUILD = activeMartBuildId(ORG_ROUND_SUMMARY);

/** 사정률을 milli 정수로 올린 뒤 폭으로 내림한다. 나눗셈이 정수라 칸 경계가 행마다 흔들리지 않는다. */
function rateBucket(widthMilli: bigint): SQL {
  return sql`(floor((summary.awarded_assessment_rate * 1000) / ${widthMilli.toString()}::numeric)
    * ${widthMilli.toString()}::numeric)::bigint`;
}

/** KST 벽시계로 구간을 자른 뒤 다시 시각으로 되돌린다. UTC로 자르면 하루가 9시간 밀린다. */
function timeBucket(query: AnalysisTimeSeriesQuery): SQL {
  const resolution = sql.raw(`'${query.timeResolution}'`);
  return sql`(date_trunc(${resolution}, ${dateColumn(query.dateBasis)} at time zone ${KST_TIME_ZONE})
    at time zone ${KST_TIME_ZONE})`;
}

/**
 * 실제 점을 시간순으로 읽는다. `count(*) over ()`는 `limit`보다 먼저 계산되므로 한 질의가 잘린 목록과
 * 잘리기 전 전체 수를 함께 준다. 전체 수를 따로 물으면 두 질의 사이에 답이 갈릴 수 있다.
 */
export function analysisPointsSql(query: AnalysisTimeSeriesQuery, scope: "target" | "comparison", limit: number): SQL {
  const narrowing = scope === "target" ? analysisTargetPredicate(query) : analysisComparisonPredicate(query);
  const date = dateColumn(query.dateBasis);
  return sql`
    select summary.auction_attempt_id, summary.auction_revision_id,
           ${date} as plotted_at, summary.awarded_assessment_rate,
           count(*) over () as total_count
      from mart.org_round_summary summary
     where ${analysisBasePredicate(query)} ${narrowing}
     order by ${date}, summary.auction_attempt_id
     limit ${limit}`;
}

/**
 * 겹쳐 찍을 기관들의 점을 한 질의로 읽는다. 기관마다 따로 물으면 여섯 번의 왕복이 되고, 그 사이
 * build가 바뀌면 한 그림 안의 점들이 서로 다른 발행을 보게 된다(ADR 0034).
 *
 * 기관별 상한은 `row_number`로 건다 — 전체를 자르면 앞선 기관이 상한을 다 쓰고 뒤 기관이 한 점도 못
 * 받는다. 대상 기관 술어를 쓰지 않는 이유는 여기서 좁히는 것이 기관 축 하나뿐이기 때문이다.
 */
export function analysisOverlayPointsSql(query: AnalysisCohortQuery, limitPerOrganization: number): SQL {
  const date = dateColumn(query.dateBasis);
  const ids = bigintArrayLiteral(query.overlayOrganizationIds);
  return sql`
    select ranked.organization_id, ranked.auction_attempt_id, ranked.auction_revision_id,
           ranked.plotted_at, ranked.awarded_assessment_rate, ranked.total_count
      from (
        select summary.organization_id,
               summary.auction_attempt_id,
               summary.auction_revision_id,
               ${date} as plotted_at,
               summary.awarded_assessment_rate,
               count(*) over (partition by summary.organization_id) as total_count,
               row_number() over (partition by summary.organization_id order by ${date},
                                  summary.auction_attempt_id) as position
          from mart.org_round_summary summary
         where ${analysisBasePredicate(query)}
           and summary.organization_id = any(${ids}::bigint[])
      ) ranked
     where ranked.position <= ${limitPerOrganization}
     order by ranked.organization_id, ranked.plotted_at, ranked.auction_attempt_id`;
}

/**
 * 밀도 칸을 접는다. 칸 접기를 SQL이 하는 이유는 전국 5.7년이 회차 23만 건이고, 그것을 application으로
 * 올려 세면 인덱스만 읽고 끝날 일이 heap 전체 전송이 되기 때문이다(EAT-198 실측 16.5ms).
 *
 * `sum(count(*)) over ()`도 `limit`보다 먼저 계산되므로 잘린 칸 목록과 잘리기 전 전체 관측 수가 함께 온다.
 */
export function analysisDensitySql(query: AnalysisTimeSeriesQuery): SQL {
  return sql`
    select ${timeBucket(query)} as from_at,
           ${rateBucket(query.rateBinWidthMilli)} as rate_from_milli,
           count(*) as cell_count,
           sum(count(*)) over () as total_count
      from mart.org_round_summary summary
     where ${analysisBasePredicate(query)} ${analysisComparisonPredicate(query)}
     group by 1, 2
     order by 1, 2
     limit ${DENSITY_CELL_LIMIT + 1}`;
}

/**
 * 두 집단에 함께 드는 관측 수다. 전국 비교에서는 기관 관측이 모두 비교군 안에 있어 기관 표본 수와
 * 같아지지만, 그 등식을 여기서 가정하지 않고 두 술어를 실제로 겹쳐 센다. 지역 비교가 붙는 순간
 * 기관이 그 지역 밖일 수 있고, 그때 가정해 둔 등식은 조용히 틀린 수를 낸다.
 */
export function analysisOverlapSql(query: AnalysisTimeSeriesQuery): SQL {
  return sql`
    select count(*) as overlap_count
      from mart.org_round_summary summary
     where ${analysisBasePredicate(query)} ${analysisTargetPredicate(query)} ${analysisComparisonPredicate(query)}`;
}

/**
 * 요청 기간의 달별 보유율이다. 한 달에 여러 지역 행이 걸리므로 가장 나쁜 값을 고른다.
 *
 * 기관 코호트는 그 달의 모든 지역 판정 중 최악값을 쓴다. 보유율 표에 기관 축이 없어 그 기관의 회차가
 * 어느 지역 수집에서 왔는지 말할 수 없기 때문이며, 전국 분모만 보면 가장 낙관적인 값을 고르는 것이다.
 * 전국 비교군의 모집단도 모든 지역이라 같은 값이고, 지역 비교군만 그 지역의 행으로 좁힌다.
 *
 * 지역 비교에서 그 달에 그 지역 행이 없으면 값이 없다. 그것을 기관 쪽 최악값으로 메우면 묻지 않은
 * 모집단의 판정을 그 지역의 판정이라고 말하는 것이므로, null로 두고 번역은 use case가 한다(PDR-0003).
 */
export function analysisCoverageSql(
  query: AnalysisTimeSeriesQuery,
  fromMonthFirstDay: string,
  toMonthFirstDay: string,
): SQL {
  const scope = query.comparisonScope;
  const worst = worstCoverageOrder(sql`cov.coverage`);
  const comparison = scope.kind === "national"
    ? sql`(array_agg(cov.coverage order by ${worst}))[1]`
    : sql`(array_agg(cov.coverage order by ${worst})
             filter (where cov.region_code_value_id = ${scope.codeValueId}::bigint))[1]`;
  return sql`
    select to_char(cov.month_kst, 'YYYY-MM') as month_kst,
           (array_agg(cov.coverage order by ${worst}))[1] as target_coverage,
           ${comparison} as comparison_coverage
      from mart.build_coverage cov
     where cov.build_id = ${ACTIVE_BUILD}
       and cov.month_kst >= ${fromMonthFirstDay}::date
       and cov.month_kst <= ${toMonthFirstDay}::date
     group by 1
     order by 1`;
}

/**
 * 요청 기간의 달별 제외 공고 수다(ADR 0061 결정 6). 보유율과 같은 활성 build에서 읽어야 두 사실이 같은 시점을
 * 말한다. 제외는 전국 수라 비교 범위를 걸지 않는다 — 원장에는 지역·기관 축이 없고, 그것을 지역별로 나눠 말하면
 * 우리가 만든 귀속이 된다.
 */
export function analysisExclusionSql(fromMonthFirstDay: string, toMonthFirstDay: string): SQL {
  return sql`
    select to_char(excluded.month_kst, 'YYYY-MM') as month_kst,
           excluded.excluded_auction_count,
           excluded.unresolved_auction_count
      from mart.build_exclusion_month excluded
     where excluded.build_id = ${ACTIVE_BUILD}
       and excluded.month_kst >= ${fromMonthFirstDay}::date
       and excluded.month_kst <= ${toMonthFirstDay}::date
     order by 1`;
}

/**
 * @module 책임: 분석 달마다 값 port를 분포와 같은 코호트 술어 위의 KST 달별 건수·평균·분위 집계로 구현한다.
 *
 * 두 집단을 따로 한 번씩 센다. 분포와 같은 이유다 — 한 번의 훑기로 가르면 대상·비교 술어를 불리언으로 다시 써야 하고 코호트 정의가
 * 두 벌이 된다. 활성 build는 계보를 먼저 읽고 그 build id를 두 질의에 넘겨 고정한다 — 요청 도중 build가 바뀌어도 `meta.build`와 두
 * 집단의 달 줄이 같은 build에서 온다(AGENTS 7).
 */
import { sql, type SQL } from "drizzle-orm";
import type { AnalysisCohortQuery } from "../../../application/analysis-time-series-reader";
import {
  analysisAxisRateOf,
  analysisBasePredicate,
  analysisComparisonPredicate,
  analysisRateScale,
  analysisRateValue,
  analysisTargetPredicate,
  dateColumn,
} from "../../../infrastructure/drizzle/analysis-time-series-query";
import type { AuctionReadDatabase } from "../../../infrastructure/drizzle/drizzle-auction-reader";
import { ORG_ROUND_SUMMARY, readActiveMartBuildLineage } from "../../../infrastructure/drizzle/drizzle-mart-build-reader";
import { KST_TIME_ZONE, kstMonth } from "../../../domain/kst-month";
import type { AnalysisMonthlyReader, AnalysisMonthlyReading, AnalysisMonthStatsReading } from "../../application/analysis-monthly-reader";

interface MonthRow {
  readonly month: string;
  readonly count: number | string;
  readonly mean: string | null;
  readonly p10: string | null;
  readonly p25: string | null;
  readonly p50: string | null;
  readonly p75: string | null;
  readonly p90: string | null;
}

/**
 * 달마다 집계다. 달은 날짜 기준 열을 KST 벽시계로 옮겨 자른다 — UTC로 자르면 매달 1일 0~9시 회차가 앞 달로 밀린다. 분위는 실제 관측
 * 값(`percentile_disc`)이라 두 값 사이를 지어내지 않고, 평균만 관측이 아니어서 그 축의 자릿수로 반올림한다.
 */
function monthlySql(query: AnalysisCohortQuery, build: SQL, population: SQL): SQL {
  const rate = analysisRateValue(query.rateBasis);
  const quantile = (fraction: string) => sql`(percentile_disc(${sql.raw(fraction)}) within group (order by ${rate}))::text`;
  return sql`
    select to_char(${dateColumn(query.dateBasis)} at time zone ${KST_TIME_ZONE}, 'YYYY-MM') as month,
           count(*)::int as count,
           round(avg(${rate}), ${sql.raw(String(analysisRateScale(query.rateBasis)))})::text as mean,
           ${quantile("0.1")} as p10,
           ${quantile("0.25")} as p25,
           ${quantile("0.5")} as p50,
           ${quantile("0.75")} as p75,
           ${quantile("0.9")} as p90
      from mart.org_round_summary summary
     where ${analysisBasePredicate(query, build)} ${population}
     group by 1
     order by 1`;
}

function monthRowsOf(query: AnalysisCohortQuery, result: unknown): AnalysisMonthStatsReading[] {
  const rows = Array.isArray(result) ? result as readonly MonthRow[] : [];
  const rate = (value: string | null) => analysisAxisRateOf(query.rateBasis, value);
  return rows.map((row) => ({
    month: kstMonth(row.month),
    count: Number(row.count),
    mean: rate(row.mean),
    p10: rate(row.p10),
    p25: rate(row.p25),
    p50: rate(row.p50),
    p75: rate(row.p75),
    p90: rate(row.p90),
  }));
}

export class DrizzleAnalysisMonthlyReader implements AnalysisMonthlyReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  async readMonthly(query: AnalysisCohortQuery): Promise<AnalysisMonthlyReading> {
    const lineage = await readActiveMartBuildLineage(this.database, ORG_ROUND_SUMMARY, query.itemFilter.withReadings);
    if (lineage === null) return { lineage, target: [], comparison: [] };
    const build = sql`${lineage.buildId}::bigint`;
    const [target, comparison] = await Promise.all([
      this.database.execute(monthlySql(query, build, analysisTargetPredicate(query))),
      this.database.execute(monthlySql(query, build, analysisComparisonPredicate(query))),
    ]);
    return { lineage, target: monthRowsOf(query, target), comparison: monthRowsOf(query, comparison) };
  }
}

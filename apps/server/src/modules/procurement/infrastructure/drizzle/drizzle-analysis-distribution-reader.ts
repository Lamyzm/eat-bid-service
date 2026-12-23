/**
 * @module 책임: 분석 낙찰값 분포 port를 시간축과 같은 코호트 술어 위의 값 축별 구간 집계와 집단 요약으로 구현한다.
 *
 * 두 집단을 따로 한 번씩 센다. 한 번의 훑기로 두 집단을 가르려면 대상·비교 술어를 불리언으로 다시 써야 하고,
 * 그러면 코호트 정의가 두 벌이 된다. 활성 build는 모든 질의가 같은 하위 질의로 고정한다.
 */
import { sql, type SQL } from "drizzle-orm";
import type {
  AnalysisBinCounts,
  AnalysisDistributionQuery,
  AnalysisDistributionReader,
  AnalysisDistributionReading,
  AnalysisDistributionSummaryReading,
} from "../../application/analysis-distribution-reader";
import {
  analysisAxisRateOf,
  analysisBasePredicate,
  analysisComparisonPredicate,
  analysisRateValue,
  analysisTargetPredicate,
} from "./analysis-time-series-query";
import type { AuctionReadDatabase } from "./drizzle-auction-reader";
import { ORG_ROUND_SUMMARY, readActiveMartBuildLineage } from "./drizzle-mart-build-reader";

/**
 * 구간 번호다. milli 정수로 올린 뒤 정수 나눗셈으로 내린다 — 부동소수로 나누면 90.100 같은 경계 값이 칸마다
 * 흔들린다. 아래 밖은 -1, 위 밖은 `binCount`로 모은다. 기초금액 대비 값(소수 넷째)도 경계가 0.1%p 배수라 같은 셈이 맞다.
 */
function binIndex(query: AnalysisDistributionQuery): SQL {
  return sql`least(greatest(
      floor((${analysisRateValue(query.rateBasis)} * 1000 - ${query.binFromMilli.toString()}::numeric)
            / ${query.binWidthMilli.toString()}::numeric),
      -1), ${query.binCount})::int`;
}

function binCountsSql(query: AnalysisDistributionQuery, population: SQL): SQL {
  return sql`
    select ${binIndex(query)} as bin, count(*)::int as count
      from mart.org_round_summary summary
     where ${analysisBasePredicate(query)} ${population}
     group by 1`;
}

/**
 * 집단 요약이다. 가운데 값은 `percentile_disc`라 실제로 관측된 값 하나다 — 보간하면 아무도 낙찰하지 않은 값을 가운데라고 말한다.
 * `below`보다 **낮은** 회차만 센다(같은 값은 빼서 "그 값보다 낮게 낙찰"과 뜻을 맞춘다).
 */
function summarySql(query: AnalysisDistributionQuery, population: SQL, below: string | null): SQL {
  const rate = analysisRateValue(query.rateBasis);
  const belowCount = below === null
    ? sql`null::int`
    : sql`(count(*) filter (where ${rate} < ${below}::numeric))::int`;
  return sql`
    select (percentile_disc(0.5) within group (order by ${rate}))::text as median,
           ${belowCount} as below_count
      from mart.org_round_summary summary
     where ${analysisBasePredicate(query)} ${population}`;
}

function countsOf(result: unknown): AnalysisBinCounts {
  const rows = Array.isArray(result) ? result as ReadonlyArray<{ bin: number; count: number }> : [];
  return new Map(rows.map((row) => [Number(row.bin), Number(row.count)]));
}

function summaryOf(query: AnalysisDistributionQuery, result: unknown): AnalysisDistributionSummaryReading {
  const rows = Array.isArray(result) ? result as ReadonlyArray<{ median: string | null; below_count: number | null }> : [];
  const row = rows[0];
  return {
    median: analysisAxisRateOf(query.rateBasis, row?.median ?? null),
    belowCount: row?.below_count === null || row?.below_count === undefined ? null : Number(row.below_count),
  };
}

export class DrizzleAnalysisDistributionReader implements AnalysisDistributionReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  async readDistribution(query: AnalysisDistributionQuery): Promise<AnalysisDistributionReading> {
    const target = analysisTargetPredicate(query);
    const comparison = analysisComparisonPredicate(query);
    const below = query.summary?.below?.rate ?? null;
    const [lineage, targetBins, comparisonBins, targetSummary, comparisonSummary] = await Promise.all([
      readActiveMartBuildLineage(this.database, ORG_ROUND_SUMMARY),
      this.database.execute(binCountsSql(query, target)),
      this.database.execute(binCountsSql(query, comparison)),
      query.summary === null ? null : this.database.execute(summarySql(query, target, below)),
      query.summary === null ? null : this.database.execute(summarySql(query, comparison, below)),
    ]);
    return {
      lineage,
      target: countsOf(targetBins),
      comparison: countsOf(comparisonBins),
      targetSummary: targetSummary === null ? null : summaryOf(query, targetSummary),
      comparisonSummary: comparisonSummary === null ? null : summaryOf(query, comparisonSummary),
    };
  }
}

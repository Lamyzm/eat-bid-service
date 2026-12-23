/** @module 책임: 분석 달마다 값을 두 집단의 KST 달별 건수·평균·분위로 읽는 port와 application record를 소유한다. */
import type { AnalysisAxisRate, AnalysisCohortQuery } from "../../application/analysis-time-series-reader";
import type { MartBuildLineage } from "../../application/mart-build-lineage";
import type { KstMonth } from "../../domain/kst-month";

/**
 * 한 집단의 한 달이다. 분위는 실제로 관측된 값(`percentile_disc`)이고 평균은 같은 축의 자릿수로 반올림한 값이다. 회차가 없으면
 * `count`가 0이고 값은 모두 null이다.
 */
export interface AnalysisMonthStatsRecord {
  readonly count: number;
  readonly mean: AnalysisAxisRate | null;
  readonly p10: AnalysisAxisRate | null;
  readonly p25: AnalysisAxisRate | null;
  readonly p50: AnalysisAxisRate | null;
  readonly p75: AnalysisAxisRate | null;
  readonly p90: AnalysisAxisRate | null;
}

/** 어댑터가 읽은 한 달이다. 회차가 있는 달만 온다 — 빈 달을 채우는 일은 기간을 아는 use case가 한다. */
export interface AnalysisMonthStatsReading extends AnalysisMonthStatsRecord {
  readonly month: KstMonth;
}

export interface AnalysisMonthlyReading {
  readonly lineage: MartBuildLineage | null;
  readonly target: readonly AnalysisMonthStatsReading[];
  readonly comparison: readonly AnalysisMonthStatsReading[];
}

/** 달 경계는 코호트의 날짜 기준(`dateBasis`) 열을 KST로 자른다. 기간 경계와 같은 열이어야 회차가 자기 달 밖에 서지 않는다. */
export interface AnalysisMonthlyReader {
  readMonthly(query: AnalysisCohortQuery): Promise<AnalysisMonthlyReading>;
}

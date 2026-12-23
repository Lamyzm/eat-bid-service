/** @module 책임: 분석 낙찰값 분포를 두 집단의 같은 값 구간 건수와 집단 요약으로 읽는 port와 application record를 소유한다. */
import type { AnalysisAxisRate, AnalysisCohortQuery } from "./analysis-time-series-reader";
import type { MartBuildLineage } from "./mart-build-lineage";

/**
 * 구간 경계는 use case가 정한다. 어댑터가 집단마다 경계를 따로 잡으면 같은 막대 높이가 다른 구간을 말한다.
 * 첫 구간 아래는 `-1`, 마지막 구간 이상은 `binCount` 자리로 모아 센다. 값 축은 코호트의 `rateBasis`가 정한다.
 *
 * `summary`가 null이 아니면 집단마다 가운데 값과 `below`보다 낮은 회차 수를 함께 읽는다. `below`는 코호트와 같은 축의 값이어야 한다.
 */
export interface AnalysisDistributionQuery extends AnalysisCohortQuery {
  readonly binFromMilli: bigint;
  readonly binWidthMilli: bigint;
  readonly binCount: number;
  readonly summary: { readonly below: AnalysisAxisRate | null } | null;
}

/** 한 집단의 구간별 건수다. 키는 구간 번호이며 `-1`은 아래 밖, `binCount`는 위 밖이다. */
export type AnalysisBinCounts = ReadonlyMap<number, number>;

/** 한 집단의 요약이다. 집단이 비면 가운데 값이 null이고, `below`를 묻지 않았으면 `belowCount`가 null이다. */
export interface AnalysisDistributionSummaryReading {
  readonly median: AnalysisAxisRate | null;
  readonly belowCount: number | null;
}

export interface AnalysisDistributionReading {
  readonly lineage: MartBuildLineage | null;
  readonly target: AnalysisBinCounts;
  readonly comparison: AnalysisBinCounts;
  /** 요약을 묻지 않았으면 null이다. */
  readonly targetSummary: AnalysisDistributionSummaryReading | null;
  readonly comparisonSummary: AnalysisDistributionSummaryReading | null;
}

export interface AnalysisDistributionReader {
  readDistribution(query: AnalysisDistributionQuery): Promise<AnalysisDistributionReading>;
}

/**
 * @module 책임: 분석 낙찰값 분포의 값 축별 구간 경계를 정하고 두 집단을 같은 경계로 세어 구간·구간 밖·전체·요약으로 조립한다.
 *
 * 경계를 여기서 정하는 이유는 두 집단과 화면이 같은 경계를 봐야 하기 때문이다. 하한율을 기준으로 잡는 이유는 사용자가
 * "하한에서 얼마나 위에서 낙찰됐나"로 읽기 때문이다 — 0.1%p 칸이 하한과 어긋나면 하한 바로 위 칸이 하한 아래 회차와 섞인다.
 */
import { Effect } from "effect";
import type { BidRate } from "@eatbid/domain";
import { assertAnalysisAxesExist, type AnalysisRegionNotFound } from "./analysis-axes";
import type {
  AnalysisBinCounts,
  AnalysisDistributionReader,
  AnalysisDistributionSummaryReading,
} from "./analysis-distribution-reader";
import type {
  AnalysisAxisRate,
  AnalysisBaseAmountRange,
  AnalysisComparisonScope,
  AnalysisItemFilter,
  AnalysisRateBasis,
  AnalysisTimeSeriesReader,
} from "./analysis-time-series-reader";
import { rateTextMilli } from "./distribution-statistics";
import { ProcurementDependencyUnavailable } from "./failures";
import type { AnalysisPeriodInput } from "./find-analysis-time-series";
import type { OrganizationNotFound } from "./organization-not-found";
import type { MartBuildLineage } from "./mart-build-lineage";
import { kstDayAfter, kstDayStart } from "../domain/kst-day";
import type { OrganizationId } from "../domain/organization-id";

export interface FindAnalysisDistributionInput {
  readonly targetOrganizationId: OrganizationId;
  readonly excludeAttemptId: bigint | null;
  readonly period: AnalysisPeriodInput;
  readonly dateBasis: "opened" | "announced";
  readonly comparisonScope: AnalysisComparisonScope;
  readonly floorRate: BidRate;
  readonly awardMethodCodeValueId: bigint;
  readonly listCountMin: number | null;
  readonly listCountMax: number | null;
  readonly itemFilter: AnalysisItemFilter;
  readonly rateBasis: AnalysisRateBasis;
  readonly baseAmountRange: AnalysisBaseAmountRange | null;
  /** 요약 요청이다. null이면 요약을 싣지 않는다. `below`는 `rateBasis`와 같은 축의 값이다. */
  readonly summary: { readonly below: AnalysisAxisRate | null } | null;
}

/**
 * 축마다의 구간이다. 폭은 둘 다 0.1%p다.
 *
 * - 사정률: 하한율에서 1%p 위까지 열 칸. 낙찰이 몰리는 자리다(2026-09 서울 실측 99%가 그 안).
 * - 기초금액 대비: 하한율 1.6%p 아래에서 6.4%p 폭 예순네 칸. 이 축의 낙찰은 예정가격이 기초금액보다 높고 낮은 만큼 하한율 양쪽으로
 *   퍼진다. 공고 상세 시안(펼침판)이 하한율 0.2%p 아래부터 4.8%p를 그리므로 그 창을 다 덮고 아래로 1.4%p를 더 본다. 예순넷은 공개
 *   계약의 구간 상한이다.
 */
const BIN_WIDTH_MILLI = 100n;
const BIN_GEOMETRY: Readonly<Record<AnalysisRateBasis, { readonly belowFloorMilli: bigint; readonly binCount: number }>> = {
  assessment: { belowFloorMilli: 0n, binCount: 10 },
  base: { belowFloorMilli: 1_600n, binCount: 64 },
};

export interface DistributionBinRecord {
  readonly fromMilli: bigint;
  readonly toMilli: bigint;
  readonly targetCount: number;
  readonly comparisonCount: number;
}

export interface AnalysisDistributionResult {
  readonly input: FindAnalysisDistributionInput;
  readonly lineage: MartBuildLineage | null;
  readonly bins: readonly DistributionBinRecord[];
  readonly targetOutside: { readonly below: number; readonly above: number };
  readonly comparisonOutside: { readonly below: number; readonly above: number };
  readonly targetTotal: number;
  readonly comparisonTotal: number;
  /** 요약을 묻지 않았으면 null이다. */
  readonly targetSummary: AnalysisDistributionSummaryReading | null;
  readonly comparisonSummary: AnalysisDistributionSummaryReading | null;
}

function total(counts: AnalysisBinCounts): number {
  let sum = 0;
  for (const count of counts.values()) sum += count;
  return sum;
}

/** 첫 구간의 아래 끝이다. 기초금액 대비 값은 음수가 없으므로 0 밑으로 내려가지 않는다. */
function binFromMilli(floorRate: BidRate, basis: AnalysisRateBasis): bigint {
  const from = rateTextMilli(floorRate) - BIN_GEOMETRY[basis].belowFloorMilli;
  return from < 0n ? 0n : from;
}

/**
 * 활성 build가 없으면 요약도 모른다. 빈 집합의 `count`는 0이지만 그것을 싣으면 "낮은 회차 0건"이 "자료 없음"을 덮는다 — 계약대로 둘 다
 * null로 둔다.
 */
function summaryOf(
  input: FindAnalysisDistributionInput,
  lineage: MartBuildLineage | null,
  reading: AnalysisDistributionSummaryReading | null,
): AnalysisDistributionSummaryReading | null {
  if (input.summary === null) return null;
  if (lineage === null || reading === null) return { median: null, belowCount: null };
  return reading;
}

export class FindAnalysisDistribution {
  constructor(
    private readonly reader: AnalysisDistributionReader,
    private readonly axes: AnalysisTimeSeriesReader,
  ) {}

  execute(input: FindAnalysisDistributionInput): Effect.Effect<
    AnalysisDistributionResult,
    ProcurementDependencyUnavailable | OrganizationNotFound | AnalysisRegionNotFound,
    never
  > {
    const fromMilli = binFromMilli(input.floorRate, input.rateBasis);
    const { binCount } = BIN_GEOMETRY[input.rateBasis];
    return assertAnalysisAxesExist(this.axes, input.targetOrganizationId, input.comparisonScope).pipe(
      Effect.flatMap(() => Effect.tryPromise({
        try: () => this.reader.readDistribution({
          targetOrganizationId: input.targetOrganizationId,
          excludeAttemptId: input.excludeAttemptId,
          from: kstDayStart(input.period.from),
          before: kstDayAfter(input.period.to),
          dateBasis: input.dateBasis,
          floorRateMilli: rateTextMilli(input.floorRate),
          awardMethodCodeValueId: input.awardMethodCodeValueId,
          listCountMin: input.listCountMin,
          listCountMax: input.listCountMax,
          itemFilter: input.itemFilter,
          // 겹쳐 찍을 기관은 표시 축이라 분포의 집합을 바꾸지 않는다(PDR-0007).
          overlayOrganizationIds: [],
          comparisonScope: input.comparisonScope,
          rateBasis: input.rateBasis,
          baseAmountRange: input.baseAmountRange,
          binFromMilli: fromMilli,
          binWidthMilli: BIN_WIDTH_MILLI,
          binCount,
          summary: input.summary,
        }),
        catch: (cause) => new ProcurementDependencyUnavailable(cause),
      })),
      Effect.map((reading) => ({
        input,
        lineage: reading.lineage,
        // 자료가 없으면 구간도 없다. 빈 칸을 0으로 채우면 "관측 0건"과 "아직 없음"이 같아진다(ADR 0011).
        bins: reading.lineage === null ? [] : Array.from({ length: binCount }, (_, index) => ({
          fromMilli: fromMilli + BIN_WIDTH_MILLI * BigInt(index),
          toMilli: fromMilli + BIN_WIDTH_MILLI * BigInt(index + 1),
          targetCount: reading.target.get(index) ?? 0,
          comparisonCount: reading.comparison.get(index) ?? 0,
        })),
        targetOutside: { below: reading.target.get(-1) ?? 0, above: reading.target.get(binCount) ?? 0 },
        comparisonOutside: { below: reading.comparison.get(-1) ?? 0, above: reading.comparison.get(binCount) ?? 0 },
        targetTotal: total(reading.target),
        comparisonTotal: total(reading.comparison),
        targetSummary: summaryOf(input, reading.lineage, reading.targetSummary),
        comparisonSummary: summaryOf(input, reading.lineage, reading.comparisonSummary),
      })),
    );
  }
}

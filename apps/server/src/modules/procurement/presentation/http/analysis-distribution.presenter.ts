/** @module 책임: 분석 낙찰값 분포 application 결과를 값 축(사정률·기초금액 대비)별 공개 V1 분포 응답으로 직렬화하는 순수 presenter다. */
import { moneyCodec, type AnalysisDistributionV1Response } from "@eatbid/contracts";
import { baseRelativeBidRate, canonicalDecimal } from "@eatbid/domain";
import { z } from "zod";
import { baseRelativeBidRateWire, martBuildLineageWire, observedBidRateWire } from "../../../../platform/http/wire";
import type { AnalysisDistributionSummaryReading } from "../../application/analysis-distribution-reader";
import type { AnalysisAxisRate, AnalysisBaseAmountRange } from "../../application/analysis-time-series-reader";
import { rateMilliText } from "../../application/distribution-statistics";
import type { AnalysisDistributionResult } from "../../application/find-analysis-distribution";

interface AnalysisDistributionPresentation {
  /** 요청이 값 축을 보냈는지다. 보내지 않은 사정률 요청에 `rateBasis`를 실으면 옛 화면이 모르는 key를 받는다. */
  readonly echoRateBasis: boolean;
}

// 사정률 구간 경계는 milli 정수에서 만든 소수 셋째 문자열이다.
function assessmentEdge(milli: bigint) {
  return { value: rateMilliText(milli), unit: "percentage-points" as const };
}

// 기초금액 대비 구간 경계다. 경계가 0.1%p 배수라 소수 셋째에 0을 붙이면 그 축의 넷째 자리 값과 같다.
function baseEdge(milli: bigint) {
  return baseRelativeBidRateWire(baseRelativeBidRate(canonicalDecimal(`${rateMilliText(milli)}0`, 4)));
}

/** 축이 붙은 값을 그 축의 wire로 옮긴다. 응답 갈래와 값의 축은 use case가 같은 `rateBasis`로 맞춘다. */
export function axisRateWire(value: AnalysisAxisRate | null) {
  if (value === null) return null;
  return value.basis === "base" ? baseRelativeBidRateWire(value.rate) : observedBidRateWire(value.rate);
}

function summaryWire(summary: AnalysisDistributionSummaryReading | null) {
  return summary === null ? undefined : { median: axisRateWire(summary.median), belowCount: summary.belowCount };
}

/** 기초금액 범위는 요청이 보냈을 때만 되돌린다. */
export function baseAmountRangeWire(range: AnalysisBaseAmountRange | null) {
  return range === null ? undefined : { min: z.encode(moneyCodec, range.min), max: z.encode(moneyCodec, range.max) };
}

export function toAnalysisDistributionResponse(
  result: AnalysisDistributionResult,
  presentation: AnalysisDistributionPresentation,
): AnalysisDistributionV1Response {
  const baseAmountRange = baseAmountRangeWire(result.input.baseAmountRange);
  const targetSummary = summaryWire(result.targetSummary);
  const comparisonSummary = summaryWire(result.comparisonSummary);
  const common = {
    targetOutside: result.targetOutside,
    comparisonOutside: result.comparisonOutside,
    ...(targetSummary === undefined ? {} : { targetSummary }),
    ...(comparisonSummary === undefined ? {} : { comparisonSummary }),
    meta: {
      targetTotal: result.targetTotal,
      comparisonTotal: result.comparisonTotal,
      build: martBuildLineageWire(result.lineage),
      ...(baseAmountRange === undefined ? {} : { baseAmountRange }),
    },
  };
  if (result.input.rateBasis === "base") {
    return {
      rateBasis: "base",
      bins: result.bins.map((bin) => ({
        from: baseEdge(bin.fromMilli),
        to: baseEdge(bin.toMilli),
        targetCount: bin.targetCount,
        comparisonCount: bin.comparisonCount,
      })),
      ...common,
    };
  }
  return {
    ...(presentation.echoRateBasis ? { rateBasis: "assessment" as const } : {}),
    bins: result.bins.map((bin) => ({
      from: assessmentEdge(bin.fromMilli),
      to: assessmentEdge(bin.toMilli),
      targetCount: bin.targetCount,
      comparisonCount: bin.comparisonCount,
    })),
    ...common,
  };
}

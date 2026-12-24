/** @module 책임: 분석 달마다 값 application 결과를 값 축별 공개 V1 응답(달 줄·집단 요약·기준 build)으로 직렬화하는 순수 presenter다. */
import type { AnalysisMonthlyV1Response } from "@eatbid/contracts";
import { itemReadBuildLineageWire } from "../../../shared/item-reading/presentation/http/item-reading-wire";
import { axisRateWire, baseAmountRangeWire } from "./analysis-axis-wire";
import type { AnalysisMonthStatsRecord } from "../../application/analysis-monthly-reader";
import type { AnalysisMonthlyResult } from "../../application/find-analysis-monthly";

function statsWire(stats: AnalysisMonthStatsRecord) {
  return {
    count: stats.count,
    mean: axisRateWire(stats.mean),
    p10: axisRateWire(stats.p10),
    p25: axisRateWire(stats.p25),
    p50: axisRateWire(stats.p50),
    p75: axisRateWire(stats.p75),
    p90: axisRateWire(stats.p90),
  };
}

export function toAnalysisMonthlyResponse(result: AnalysisMonthlyResult): AnalysisMonthlyV1Response {
  const baseAmountRange = baseAmountRangeWire(result.input.baseAmountRange);
  const months = result.months.map((month) => ({
    month: month.month,
    from: month.from,
    through: month.through,
    target: statsWire(month.target),
    comparison: statsWire(month.comparison),
  }));
  const meta = {
    targetTotal: result.targetTotal,
    comparisonTotal: result.comparisonTotal,
    build: itemReadBuildLineageWire(result.lineage),
    ...(baseAmountRange === undefined ? {} : { baseAmountRange }),
  };
  // 두 갈래의 값 wire는 모양이 같고 atom(자릿수)만 다르다. 값의 축은 use case가 요청의 `rateBasis` 하나로 맞췄다.
  return result.input.rateBasis === "base"
    ? { rateBasis: "base", months, meta }
    : { rateBasis: "assessment", months, meta };
}

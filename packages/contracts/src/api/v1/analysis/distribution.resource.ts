/** @module 책임: 분석 낙찰값 분포의 값 축별 구간 한 칸·집단 요약과 구간 밖 건수, 기준 build meta resource를 정의한다. */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../atoms/count";
import { itemReadBuildLineageSchema } from "../../../values/item-reading";
import { baseRelativeBidRateWireSchema, observedBidRateWireSchema } from "../../../values/rate";
import { analysisBaseAmountRangeSchema } from "./filter.resource";

/**
 * 사정률 구간 하나와 두 집단의 건수다. 경계는 `[from, to)`이고 **두 집단에 같은 경계**를 쓴다 — 경계가
 * 다르면 같은 막대 높이가 다른 구간을 말한다(analysis-common-contracts §5). 비중은 싣지 않는다. 비중의
 * 분모(집단 전체 수)가 응답에 있으므로 화면이 계산하고, 두 곳에서 반올림이 갈리지 않는다.
 */
export const analysisDistributionBinSchema = z.strictObject({
  from: observedBidRateWireSchema,
  to: observedBidRateWireSchema,
  targetCount: nonNegativeCountSchema,
  comparisonCount: nonNegativeCountSchema,
}).meta({ id: "AnalysisDistributionBin" });

/**
 * 기초금액 대비 축의 구간 하나다. 경계의 값 atom만 다르고 뜻은 `AnalysisDistributionBin`과 같다 — 분모가 다른 두 축의 경계를 한
 * atom에 담으면 화면이 사정률 칸과 기초금액 대비 칸을 같은 수로 읽는다.
 */
export const analysisBaseDistributionBinSchema = analysisDistributionBinSchema.omit({ from: true, to: true }).safeExtend({
  from: baseRelativeBidRateWireSchema,
  to: baseRelativeBidRateWireSchema,
}).meta({ id: "AnalysisBaseDistributionBin" });

/**
 * 집단 하나의 요약이다(`include=summary`). `median`은 실제로 관측된 값 하나(`percentile_disc(0.5)`)이고 집단이 비면 null이다.
 * `belowCount`는 요청의 `below`보다 **낮은**(같은 값은 빼고) 회차 수이며 `below`를 보내지 않았으면 null이다. 활성 build가 없으면 둘 다
 * null이다 — 관측 0건과 자료 없음은 `meta.build`가 가른다.
 */
export const analysisDistributionSummarySchema = z.strictObject({
  median: observedBidRateWireSchema.nullable(),
  belowCount: nonNegativeCountSchema.nullable(),
}).meta({ id: "AnalysisDistributionSummary" });

/** 기초금액 대비 축의 요약이다. 가운데 값의 atom만 다르다. */
export const analysisBaseDistributionSummarySchema = analysisDistributionSummarySchema.omit({ median: true }).safeExtend({
  median: baseRelativeBidRateWireSchema.nullable(),
}).meta({ id: "AnalysisBaseDistributionSummary" });

/**
 * 구간 밖 건수다. 첫 구간 아래(하한 미만 낙찰 포함)와 마지막 구간 이상을 따로 센다. 이 수를 빼면
 * 막대 합이 전체와 달라져, 보이지 않는 회차가 없는 것처럼 읽힌다(AGENTS 3).
 */
export const analysisDistributionOutsideSchema = z.strictObject({
  below: nonNegativeCountSchema,
  above: nonNegativeCountSchema,
}).meta({ id: "AnalysisDistributionOutside" });

export const analysisDistributionMetaSchema = z.strictObject({
  /** 각 집단의 전체 회차 수다. 구간 합 + 구간 밖 합과 같다. */
  targetTotal: nonNegativeCountSchema,
  comparisonTotal: nonNegativeCountSchema,
  build: itemReadBuildLineageSchema,
  // 요청이 `baseAmountNear`를 보냈을 때만 있다. 서버가 셈한 0.5배~2배 범위다.
  baseAmountRange: analysisBaseAmountRangeSchema.optional(),
}).meta({ id: "AnalysisDistributionMeta" });

export type AnalysisDistributionBin = z.infer<typeof analysisDistributionBinSchema>;

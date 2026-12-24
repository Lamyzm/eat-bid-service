/** @module 책임: 분석 달마다 값의 한 달 한 집단 요약(건수·평균·분위)과 달 한 줄, 기준 build meta resource를 값 축별로 정의한다. */
import { z } from "zod";

import { kstDateTextSchema, kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { itemReadBuildLineageSchema } from "../../../values/item-reading";
import { baseRelativeBidRateWireSchema, observedBidRateWireSchema } from "../../../values/rate";
import { analysisBaseAmountRangeSchema } from "./filter.resource";

/**
 * 사정률 축에서 한 집단의 한 달이다. 분위(`p10`~`p90`)는 실제로 관측된 값(`percentile_disc`)이고, 평균은 관측이 아니라 그 값들에서
 * 셈한 파생값을 같은 축의 자릿수(소수 셋째)로 반올림한 것이다 — atom은 같은 축이라 같지만 원천이 낸 값으로 읽지 않는다. 그 달에 회차가 없으면 `count`가 0이고 값은 모두 null이다 — 0으로 채우면 "낙찰이 없던 달"이 "0%에 낙찰된 달"이 된다.
 */
export const analysisMonthlyStatsSchema = z.strictObject({
  count: nonNegativeCountSchema,
  mean: observedBidRateWireSchema.nullable().meta({
    description: "Derived: the month's mean of observed assessment rates, rounded to the axis scale (three fractional digits); not a source value.",
  }),
  p10: observedBidRateWireSchema.nullable(),
  p25: observedBidRateWireSchema.nullable(),
  p50: observedBidRateWireSchema.nullable(),
  p75: observedBidRateWireSchema.nullable(),
  p90: observedBidRateWireSchema.nullable(),
}).meta({ id: "AnalysisMonthlyStats" });

/** 기초금액 대비 축의 한 달이다. 값 atom만 다르고 평균은 소수 넷째로 반올림한다. */
export const analysisBaseMonthlyStatsSchema = analysisMonthlyStatsSchema
  .omit({ mean: true, p10: true, p25: true, p50: true, p75: true, p90: true })
  .safeExtend({
    mean: baseRelativeBidRateWireSchema.nullable().meta({
      description: "Derived: the month's mean of base-relative award rates, rounded to the axis scale (four fractional digits).",
    }),
    p10: baseRelativeBidRateWireSchema.nullable(),
    p25: baseRelativeBidRateWireSchema.nullable(),
    p50: baseRelativeBidRateWireSchema.nullable(),
    p75: baseRelativeBidRateWireSchema.nullable(),
    p90: baseRelativeBidRateWireSchema.nullable(),
  })
  .meta({ id: "AnalysisBaseMonthlyStats" });

/**
 * 요청 기간의 한 달이다. 기간이 달 중간에서 시작하거나 끝나면 `from`·`through`가 그 날이다(양끝 포함 KST 달력일) — 화면이 "N일부터"를
 * 다시 셈하지 않는다. 회차가 없는 달도 줄로 온다. 달을 빼면 그림의 가로축이 그 달을 건너뛰어 앞뒤 달이 붙어 보인다.
 */
export const analysisMonthSchema = z.strictObject({
  month: kstMonthTextSchema,
  from: kstDateTextSchema,
  through: kstDateTextSchema,
  target: analysisMonthlyStatsSchema,
  comparison: analysisMonthlyStatsSchema,
}).meta({ id: "AnalysisMonth" });

export const analysisBaseMonthSchema = analysisMonthSchema.omit({ target: true, comparison: true }).safeExtend({
  target: analysisBaseMonthlyStatsSchema,
  comparison: analysisBaseMonthlyStatsSchema,
}).meta({ id: "AnalysisBaseMonth" });

export const analysisMonthlyMetaSchema = z.strictObject({
  /** 각 집단의 기간 전체 회차 수다. 달마다 `count`의 합과 같다. */
  targetTotal: nonNegativeCountSchema,
  comparisonTotal: nonNegativeCountSchema,
  build: itemReadBuildLineageSchema,
  // 요청이 `baseAmountNear`를 보냈을 때만 있다. 서버가 셈한 0.5배~2배 범위다.
  baseAmountRange: analysisBaseAmountRangeSchema.optional(),
}).meta({ id: "AnalysisMonthlyMeta" });

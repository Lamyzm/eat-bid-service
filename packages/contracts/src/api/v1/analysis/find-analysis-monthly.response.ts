/** @module 책임: 분석 달마다 값 조회의 공개 V1 응답 봉투 계약을 값 축별 판별 union으로 소유한다. */
import { z } from "zod";

import { analysisBaseMonthSchema, analysisMonthlyMetaSchema, analysisMonthSchema } from "./monthly.resource";

/**
 * 달 줄의 상한이다. 분석 기간 상한(1,900일)이 걸칠 수 있는 달은 64개를 넘지 않는다. 상한이 있어야 응답 크기가 닫힌다.
 */
export const maxAnalysisMonths = 72;

/**
 * 값 축으로 가른다. 새 조회라 `rateBasis`를 늘 싣고, 축마다 값 atom이 다르다. 활성 build가 없으면 달 줄은 빈 배열이고 전체는 0이며
 * `meta.build.buildId`가 null이다 — 회차 0건인 달과 자료가 없는 기간을 같은 줄로 그리지 않는다.
 */
export const analysisMonthlyV1ResponseSchema = z.discriminatedUnion("rateBasis", [
  z.strictObject({
    rateBasis: z.literal("assessment"),
    months: z.array(analysisMonthSchema).max(maxAnalysisMonths),
    meta: analysisMonthlyMetaSchema,
  }),
  z.strictObject({
    rateBasis: z.literal("base"),
    months: z.array(analysisBaseMonthSchema).max(maxAnalysisMonths),
    meta: analysisMonthlyMetaSchema,
  }),
]).meta({ id: "EatbidApiV1AnalysisMonthly" });

export type AnalysisMonthlyV1Response = z.infer<typeof analysisMonthlyV1ResponseSchema>;

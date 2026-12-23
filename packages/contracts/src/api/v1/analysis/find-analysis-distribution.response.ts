/** @module 책임: 분석 낙찰값 분포 조회의 공개 V1 응답 봉투 계약을 값 축(사정률·기초금액 대비)별로 소유한다. */
import { z } from "zod";

import {
  analysisBaseDistributionBinSchema,
  analysisBaseDistributionSummarySchema,
  analysisDistributionBinSchema,
  analysisDistributionMetaSchema,
  analysisDistributionOutsideSchema,
  analysisDistributionSummarySchema,
} from "./distribution.resource";

/**
 * 사정률 축이다. 기관과 비교군을 **한 응답**으로 낸다. 따로 물으면 같은 조건인데 서로 다른 build를 읽어 두 막대가 다른
 * 집합을 말할 수 있다. 활성 build가 없으면 구간은 빈 배열이고 전체는 0이며 `meta.build.buildId`가 null이다.
 *
 * `rateBasis`는 요청이 값 축을 보냈을 때만 되돌린다. 보내지 않은 요청의 응답은 옛 모양 그대로다(응답 key 호환). 요약은
 * `include=summary`를 보냈을 때만 있다.
 */
const analysisAssessmentDistributionSchema = z.strictObject({
  rateBasis: z.literal("assessment").optional(),
  bins: z.array(analysisDistributionBinSchema).max(64),
  targetOutside: analysisDistributionOutsideSchema,
  comparisonOutside: analysisDistributionOutsideSchema,
  targetSummary: analysisDistributionSummarySchema.optional(),
  comparisonSummary: analysisDistributionSummarySchema.optional(),
  meta: analysisDistributionMetaSchema,
}).meta({ id: "AnalysisAssessmentDistribution" });

/**
 * 기초금액 대비 축이다(`rateBasis=base`). 모양은 사정률 축과 같고 구간 경계·가운데 값의 atom만 다르다. 이 축에서 값이 없는 회차는
 * 모집단에서 빠지므로 `meta`의 전체 수가 화면의 "낙찰 N건"이다.
 */
const analysisBaseDistributionSchema = analysisAssessmentDistributionSchema
  .omit({ rateBasis: true, bins: true, targetSummary: true, comparisonSummary: true })
  .safeExtend({
    rateBasis: z.literal("base"),
    bins: z.array(analysisBaseDistributionBinSchema).max(64),
    targetSummary: analysisBaseDistributionSummarySchema.optional(),
    comparisonSummary: analysisBaseDistributionSummarySchema.optional(),
  })
  .meta({ id: "AnalysisBaseDistribution" });

/** 두 축을 `rateBasis`로 가른다. 사정률 축은 이 key가 없을 수 있어(옛 요청) 판별 union이 아니라 일반 union이다. */
export const analysisDistributionV1ResponseSchema = z.union([
  analysisAssessmentDistributionSchema,
  analysisBaseDistributionSchema,
]).meta({ id: "EatbidApiV1AnalysisDistribution" });

export type AnalysisDistributionV1Response = z.infer<typeof analysisDistributionV1ResponseSchema>;

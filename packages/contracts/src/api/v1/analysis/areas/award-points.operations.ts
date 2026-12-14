/** @module 책임: 참가제한지역 하나의 지난 낙찰 점 operation(`listAreaAwardPoints`)의 semantic route·query·상태별 schema를 소유한다. */
import { z } from "zod";

import { bidRateTextSchema, canonicalMoneyAmountSchema } from "../../../../atoms/decimal";
import { positiveBigintTextSchema } from "../../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../../operation";
import { AWARD_POINT_CONDITIONS, awardPointConditionSchema, awardPointPeriodSchema, awardPointsV1ResponseSchema } from "./award-points.response";

/** 지역은 eaT 참가제한지역 code value의 숫자 id다. 이름·코드 문자열은 받지 않는다(AGENTS 2·6). */
const awardPointsPathSchema = z.strictObject({ eligibilityAreaId: positiveBigintTextSchema });

/**
 * 조건이다. `floorRate`·`baseAmountNear`는 조건의 **기준 값**이고(공고 상세면 그 공고의 하한율·기초금액), 켜고 끄는 것은 `off`가
 * 정한다 — 끈 조건도 기준 값을 보내야 서버가 "켜면 남는 건수"를 센다. 기준 값을 보내지 않은 조건은 없는 조건이다.
 */
export const awardPointsQuerySchema = z.strictObject({
  period: awardPointPeriodSchema.default("12m"),
  floorRate: bidRateTextSchema.optional(),
  baseAmountNear: canonicalMoneyAmountSchema.optional(),
  off: z.preprocess(
    (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
    z.array(awardPointConditionSchema).max(AWARD_POINT_CONDITIONS.length),
  ).optional(),
}).meta({ id: "AwardPointsQuery" });

/**
 * 공고·학교 상세의 지난 공고 판이 "같은 참가제한지역·같은 하한율" 점을 옅게 깐다(06 §6.1 ①). 공개 낙찰 사실이라 계정 몫이 없고
 * 로그인만 묻는다. 고객 배정·eatbid 값은 싣지 않는다.
 */
export const areaAwardPointsV1Operations = {
  listAreaAwardPoints: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "analysis", segments: ["areas", pathParameter("eligibilityAreaId"), "award-points"] },
    operationId: "listAreaAwardPoints",
    implementationOwner: "server",
    summary: "eaT 참가제한지역 하나에서 고른 기간(12달·6달)에 낙찰된 공고마다 개찰 시각·하한선 위 %p·기초금액을 점으로 내고,"
      + " 하한율·기초금액 비슷한 공고 조건과 기간 칸마다 그 칸을 바꾸면 남는 건수를 함께 싣는다.",
    tags: ["공고와 분석"],
    pathSchema: awardPointsPathSchema,
    querySchema: awardPointsQuerySchema.default({ period: "12m" }),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 활성 build가 없거나 낙찰 공고가 없으면 빈 점이며 meta가 기준 build를 말한다", schema: awardPointsV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "지역 id나 query가 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      404: { description: "eaT 참가제한지역 코드값을 찾을 수 없음", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const areaAwardPointsV1OperationRegistry = createOperationRegistry([
  areaAwardPointsV1Operations.listAreaAwardPoints,
] as const);

export type AwardPointsQuery = z.output<typeof awardPointsQuerySchema>;

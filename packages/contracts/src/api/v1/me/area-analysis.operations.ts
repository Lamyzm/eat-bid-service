/** @module 책임: 심화 분석 operation(사업장 하나 × 참가제한지역 하나 × 하한율 하나)의 semantic route·입력·상태별 schema를 소유한다. */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { bidRateTextSchema } from "../../../atoms/decimal";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { firmNameStateInclude, includeListSchema } from "../../../values/firm-name-state";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import { areaAnalysisV1ResponseSchema } from "./area-analysis.response";

/**
 * 창은 사업장별 장부와 같이 개찰 KST 달로 닫고 12달을 넘기면 400이다. 지역은 eaT 참가제한지역 코드(`eat:eligibility-area`)의 숫자
 * id 하나이고 정확히 그 코드가 붙은 공고만 센다 — 시도 전체 코드나 다른 지역 체계로 넓히지 않는다(AGENTS 6). 비우면 서버가 이
 * 사업장이 가장 많이 넣은 시군구 지역을 고른다.
 */
export const areaAnalysisQuerySchema = z.strictObject({
  fromMonth: kstMonthTextSchema,
  throughMonth: kstMonthTextSchema,
  floorRate: bidRateTextSchema,
  eligibilityAreaId: positiveBigintTextSchema.optional(),
  /** 지역 둘러보기 재료(순위·참여 수·견주기·마감 전 공고·낙찰 업체)를 함께 싣는다(#757). */
  // `name-state`는 업체 표와 낙찰 업체 이름 옆에 공개 상태를 싣는다(#681). 옛 web의 `include=explore` 한 값은 그대로 통하고, 새
  // 값을 모르는 옛 server는 400을 내므로 web은 server가 먼저 배포된 뒤에 보낸다.
  include: includeListSchema(["explore", firmNameStateInclude]).optional(),
}).meta({ id: "AreaAnalysisQuery" });

/**
 * 한 지역의 개찰 공고 전부를 이 사업장 기준 장부 줄로, 그 지역 업체마다 결과 셈을 낸다(#313). 공고 줄은 사업장별 장부와 같은 규칙이라
 * 결과·학교·공고 상세와 같은 공고가 같은 값이다.
 */
export const areaAnalysisV1Operations = {
  getBusinessAreaAnalysis: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["businesses", pathParameter("businessId"), "area-analysis"] },
    operationId: "getBusinessAreaAnalysis",
    implementationOwner: "server",
    summary: "참가제한지역 하나·하한율 하나의 개찰 공고를 이 사업장 기준 장부 줄로 싣고, 그 지역 업체마다 낙찰·하한 위·하한미달을 센다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.strictObject({ businessId: positiveBigintTextSchema }),
    querySchema: areaAnalysisQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "심화 분석 조회 성공", schema: areaAnalysisV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "사업장 id·달 창·하한율·지역 id가 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "계정 초기화 미완료 또는 남의 워크스페이스 사업장", schema: problemDetailsSchema },
      404: { description: "등록된 사업장 또는 참가제한지역을 찾을 수 없음", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const areaAnalysisV1OperationRegistry = createOperationRegistry([
  areaAnalysisV1Operations.getBusinessAreaAnalysis,
] as const);

export type AreaAnalysisQuery = z.output<typeof areaAnalysisQuerySchema>;

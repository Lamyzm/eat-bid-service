/**
 * @module 책임: 계정 몫 지역 operation 둘(`getMyAreasOverview`·`getMyAreaRecord`)의 semantic route·query·상태별 schema를 소유한다.
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../../operation";
import { areaConditionsQuerySchema } from "../../analysis/areas/area-market.resource";
import { awardPointPeriodSchema } from "../../analysis/areas/award-points.response";
import { myAreaRecordV1ResponseSchema, myAreasOverviewV1ResponseSchema } from "./areas.response";

/** 내 지역 목록은 조건 없는 고정 기간 요약만 읽는다(05 §5.3). */
export const myAreasOverviewQuerySchema = z.strictObject({
  period: awardPointPeriodSchema.default("12m"),
}).meta({ id: "MyAreasOverviewQuery" });

const versioning = { kind: "uri", prefix: "api", version: "1" } as const;

/**
 * 계정의 사업장으로 정해지는 개인 응답이라 `me` resource에 산다. eatbid 값은 싣지 않으므로 app 계정까지만 묻는다(이용권 없는 계정도 본다).
 * 지역 숫자는 공개 operation(`analysis/areas`)과 같은 mart build를 읽는다.
 */
export const myAreasV1Operations = {
  getMyAreasOverview: defineOperation({
    method: "get",
    versioning,
    route: { resource: "me", segments: ["areas", "overview"] },
    operationId: "getMyAreasOverview",
    implementationOwner: "server",
    summary: "계정 사업장들이 넣을 수 있는 참가제한지역마다 공고 수·낙찰 값 가운데(하한선 위 %p)·지금 열린 공고 수와 그 지역의 내 사업장을 조회한다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: myAreasOverviewQuerySchema.default({ period: "12m" }),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 지역이 정해진 사업장이 없으면 지역이 비어 있다", schema: myAreasOverviewV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
  getMyAreaRecord: defineOperation({
    method: "get",
    versioning,
    route: { resource: "me", segments: ["areas", pathParameter("eligibilityAreaId"), "record"] },
    operationId: "getMyAreaRecord",
    implementationOwner: "server",
    summary: "참가제한지역 하나에서 계정 사업장마다 넣은·낙찰한 공고 수와 넣은 자리(하한선 위 %p)를 지역 상세와 같은 기간·조건으로 조회한다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.strictObject({ eligibilityAreaId: positiveBigintTextSchema }),
    querySchema: areaConditionsQuerySchema.default({ period: "12m" }),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 넣은 사업장이 없으면 줄이 비어 있다", schema: myAreaRecordV1ResponseSchema },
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

export const myAreasV1OperationRegistry = createOperationRegistry([
  myAreasV1Operations.getMyAreasOverview,
  myAreasV1Operations.getMyAreaRecord,
] as const);

export type MyAreasOverviewQuery = z.output<typeof myAreasOverviewQuerySchema>;

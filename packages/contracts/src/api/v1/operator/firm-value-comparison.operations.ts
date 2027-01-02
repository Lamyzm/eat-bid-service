/** @module 책임: v1 운영자 업체 값 비교 읽기 operation의 semantic route와 상태별 schema를 소유한다(ADR 0162). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import { operatorFirmValueComparisonDetailSchema, operatorFirmValueComparisonListSchema } from "./firm-value-comparison.resource";

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 다른 업체의 성적이 실리므로 고객 화면에 열지 않는다. */
const problemResponses = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

const versioning = { kind: "uri", prefix: "api", version: "1" } as const;
const tags = ["운영자 업체 값 비교"];

export const operatorFirmValueComparisonV1Operations = {
  getOperatorFirmValueComparisons: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["firm-value-comparisons"] },
    operationId: "getOperatorFirmValueComparisons",
    implementationOwner: "server",
    summary: "업체마다 같은 공고에서 센 실제 낙찰, 추천값의 재생 낙찰, 기대 낙찰을 지금 발행의 기간 합계로 한 번에 조회한다.",
    tags,
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "업체 값 비교 목록 조회 성공", schema: operatorFirmValueComparisonListSchema } },
    problemResponses,
  }),
  getOperatorFirmValueComparison: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["firms", pathParameter("supplierPartyId"), "value-comparison"] },
    operationId: "getOperatorFirmValueComparison",
    implementationOwner: "server",
    summary: "업체 한 곳의 기간 합계와 달별 수를 조회한다. 수가 없으면 발행이 없는지 셈할 공고가 없는지 가려 준다.",
    tags,
    pathSchema: z.strictObject({ supplierPartyId: positiveBigintTextSchema }),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "업체 값 비교 조회 성공", schema: operatorFirmValueComparisonDetailSchema } },
    problemResponses: { ...problemResponses, 400: { description: "경로 형식 오류", schema: problemDetailsSchema } },
  }),
} as const;

export const operatorFirmValueComparisonV1OperationRegistry = createOperationRegistry([
  operatorFirmValueComparisonV1Operations.getOperatorFirmValueComparisons,
  operatorFirmValueComparisonV1Operations.getOperatorFirmValueComparison,
] as const);

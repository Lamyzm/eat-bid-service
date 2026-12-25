/** @module 책임: v1 운영자 값 배정 순서 operation(한 달 집계, 공고 목록)의 semantic route와 상태별 schema를 소유한다(#1395). */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import {
  operatorValueOrderBoardQuerySchema,
  operatorValueOrderBoardSchema,
  operatorValueOrderNoticesQuerySchema,
  operatorValueOrderNoticesSchema,
} from "./value-order.resource";

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 권한의 권위는 서버 `OperatorGuard`다(ADR 0089 결정 9). */
const problemResponses = {
  ...unauthenticatedProblemResponse,
  400: { description: "조건 형식 오류", schema: problemDetailsSchema },
  403: { description: "운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

const versioning = { kind: "uri", prefix: "api", version: "1" } as const;
const tags = ["운영자 값 배정"];

export const operatorValueOrderV1Operations = {
  getOperatorValueOrderBoard: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["value-orders"] },
    operationId: "getOperatorValueOrderBoard",
    implementationOwner: "server",
    summary: "한 달 동안 추천 값이 사업장과 지역마다 몇 번째로 나갔는지와 첫 번째였을 때와 견준 기대 낙찰을 조회한다.",
    tags,
    pathSchema: z.undefined(),
    querySchema: operatorValueOrderBoardQuerySchema,
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "사업장과 지역마다의 배정 집계", schema: operatorValueOrderBoardSchema } },
    problemResponses,
  }),
  listOperatorValueOrderNotices: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["value-orders", "notices"] },
    operationId: "listOperatorValueOrderNotices",
    implementationOwner: "server",
    summary: "한 달 동안 추천 값이 나간 공고마다 사업장이 연 순서, 받은 값과 기대 낙찰, 실제 투찰 결과를 최근 순으로 조회한다.",
    tags,
    pathSchema: z.undefined(),
    querySchema: operatorValueOrderNoticesQuerySchema,
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "값이 나간 공고", schema: operatorValueOrderNoticesSchema } },
    problemResponses,
  }),
} as const;

export const operatorValueOrderV1OperationRegistry = createOperationRegistry([
  operatorValueOrderV1Operations.getOperatorValueOrderBoard,
  operatorValueOrderV1Operations.listOperatorValueOrderNotices,
] as const);

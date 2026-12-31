/**
 * @module 책임: 공고마다 값이 있는지(`listMyNoticeValueStates`) operation의 semantic route·query·상태별 schema를 소유한다(#1546).
 */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { bidBoardBusinessFilterSchema } from "./bid-board-conditions.query";
import { noticeValueIdsSchema } from "./notice-values.operations";
import { myNoticeValueStatesV1ResponseSchema } from "./notice-value-states.response";

/**
 * - `ids`: 상태를 물을 열린 공고 id(1~100)다.
 * - `businessId`: 보내지 않으면 계정의 활성 등록 사업장 전부이고, 하나라도 요청 계정의 것이 아니면 403이다.
 */
export const myNoticeValueStatesQuerySchema = z.strictObject({
  ids: noticeValueIdsSchema,
  businessId: bidBoardBusinessFilterSchema.optional(),
}).meta({ id: "MyNoticeValueStatesQuery" });

/**
 * 홈의 `오늘 넣을 공고`가 값이 있는 공고, 계산 전, 하한율 88%를 나눠 셀 때 쓴다. `getMyNoticeValues`에 덧붙이지 않는 까닭은 장부다. 그 조회는
 * 응답에 실은 금액을 보인 값으로 남기는데(ADR 0068), 홈의 접힌 칸은 건수만 보이므로 그대로 부르면 보이지 않은 값이 장부에 남는다.
 */
export const myNoticeValueStatesV1Operations = {
  listMyNoticeValueStates: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["notice-value-states"] },
    operationId: "listMyNoticeValueStates",
    implementationOwner: "server",
    summary: "열린 공고(최대 100건)마다 계정의 고른 사업장이 받을 값이 있는지, 없으면 왜 없는지를 값 없이 낸다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: myNoticeValueStatesQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "공고마다 값 상태 조회 성공", schema: myNoticeValueStatesV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않음(공고 id 없음·100건 넘음 포함)", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "요청 계정의 사업장이 아닌 `businessId` 또는 계정 초기화 미완료", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myNoticeValueStatesV1OperationRegistry = createOperationRegistry([
  myNoticeValueStatesV1Operations.listMyNoticeValueStates,
] as const);

export type MyNoticeValueStatesQuery = z.output<typeof myNoticeValueStatesQuerySchema>;

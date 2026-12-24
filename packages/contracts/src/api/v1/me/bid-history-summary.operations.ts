/**
 * @module 책임: 지난 1년 넣은 공고 요약(`summarizeMyBidHistory`) operation의 semantic route·query·상태별 schema를 소유한다(#1325).
 */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { bidBoardBusinessFilterSchema } from "./bid-board-conditions.query";
import { myBidHistorySummaryV1ResponseSchema } from "./bid-history-summary.response";

/** `businessId`: 보내지 않으면 계정의 활성 등록 사업장 전부이고, 하나라도 요청 계정의 것이 아니면 403이다. */
export const myBidHistorySummaryQuerySchema = z.strictObject({
  businessId: bidBoardBusinessFilterSchema.optional(),
}).meta({ id: "MyBidHistorySummaryQuery" });

/**
 * `listMyRecentBidAreas`를 넓히지 않고 따로 둔 까닭은 기간(90일)·상한(여섯)·축(지역만)·범위(합친 수만)가 모두 달라서다. 한 응답에 합치면 옛
 * 응답의 거의 모든 칸이 바뀐다.
 */
export const myBidHistorySummaryV1Operations = {
  summarizeMyBidHistory: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["bid-history-summary"] },
    operationId: "summarizeMyBidHistory",
    implementationOwner: "server",
    summary: "계정의 고른 사업장들이 지난 1년 개찰 명단에 낸 공고를 참가제한지역과 품목마다 센 수를 사업장마다와 합쳐서 낸다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: myBidHistorySummaryQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "지난 1년 넣은 공고 요약 조회 성공", schema: myBidHistorySummaryV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "요청 계정의 사업장이 아닌 `businessId` 또는 계정 초기화 미완료", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myBidHistorySummaryV1OperationRegistry = createOperationRegistry([
  myBidHistorySummaryV1Operations.summarizeMyBidHistory,
] as const);

export type MyBidHistorySummaryQuery = z.output<typeof myBidHistorySummaryQuerySchema>;

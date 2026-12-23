/**
 * @module 책임: 최근 넣은 지역(`listMyRecentBidAreas`) operation의 semantic route·query·상태별 schema를 소유한다(#1246).
 */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { bidBoardBusinessFilterSchema } from "./bid-board-conditions.query";
import { myRecentBidAreasV1ResponseSchema } from "./recent-bid-areas.response";

/** `businessId`: 보내지 않으면 계정의 활성 등록 사업장 전부이고, 하나라도 요청 계정의 것이 아니면 403이다. */
export const myRecentBidAreasQuerySchema = z.strictObject({
  businessId: bidBoardBusinessFilterSchema.optional(),
}).meta({ id: "MyRecentBidAreasQuery" });

/**
 * 넣을 공고의 `최근 넣은 ○○시, △△시` 칩과 `참가 제한 지역` 칸의 최근 넣은 지역이 쓴다. 홈 응답의 내 참가제한지역 목록에는 건수가 없어 따로 둔다.
 */
export const myRecentBidAreasV1Operations = {
  listMyRecentBidAreas: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["recent-bid-areas"] },
    operationId: "listMyRecentBidAreas",
    implementationOwner: "server",
    summary: "계정의 고른 사업장들이 지난 90일 개찰 명단에 낸 공고를 참가제한지역마다 센 수를 많은 순으로 여섯까지 낸다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: myRecentBidAreasQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "최근 넣은 지역 조회 성공", schema: myRecentBidAreasV1ResponseSchema },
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

export const myRecentBidAreasV1OperationRegistry = createOperationRegistry([
  myRecentBidAreasV1Operations.listMyRecentBidAreas,
] as const);

export type MyRecentBidAreasQuery = z.output<typeof myRecentBidAreasQuerySchema>;

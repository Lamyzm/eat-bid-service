/** @module 책임: 개찰 전 넣은 공고(`listMyEnteredAuctions`) operation의 semantic route·query·상태별 schema를 소유한다(#1334). */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { bidBoardBusinessFilterSchema } from "./bid-board-conditions.query";
import { myEnteredAuctionsV1ResponseSchema } from "./entered-auctions.response";

/**
 * 덧붙일 칸이다. `amounts`는 사업장마다 넣은 금액(`auctions[].amounts`)이다. 이미 배포된 web은 모르는 key를 받으면 응답 전체를 거절하므로 보낸
 * 화면에만 싣는다(#1546).
 */
export const MY_ENTERED_AUCTIONS_INCLUDES = ["amounts"] as const;
export const myEnteredAuctionsIncludeSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(z.enum(MY_ENTERED_AUCTIONS_INCLUDES)).min(1).max(MY_ENTERED_AUCTIONS_INCLUDES.length),
);

/**
 * - `businessId`: 보내지 않으면 계정의 활성 등록 사업장 전부이고, 하나라도 요청 계정의 것이 아니면 403이다.
 * - `include`: 덧붙일 칸이다(`MY_ENTERED_AUCTIONS_INCLUDES`).
 */
export const myEnteredAuctionsQuerySchema = z.strictObject({
  businessId: bidBoardBusinessFilterSchema.optional(),
  include: myEnteredAuctionsIncludeSchema.optional(),
}).meta({ id: "MyEnteredAuctionsQuery" });

/**
 * 넣을 공고 목록의 `넣음` 표시와 홈의 오늘 공고 목록이 쓴다. 보이는 쪽 값(`getMyNoticeValues`)에 덧붙이지 않는 까닭은 부르는 때가 달라서다 — 그 조회는 보인 값을 장부에
 * 남기고 한 쪽만 다루는데, 넣음은 eaT에서 돌아올 때마다 다시 읽는다.
 */
export const myEnteredAuctionsV1Operations = {
  listMyEnteredAuctions: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["entered-auctions"] },
    operationId: "listMyEnteredAuctions",
    implementationOwner: "server",
    summary: "계정의 고른 사업장들이 넣은 것을 확인한 개찰 전 공고를 최근에 확인한 순으로 낸다. 목록에 없는 공고는 넣었는지 모르는 공고다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: myEnteredAuctionsQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "개찰 전 넣은 공고 조회 성공", schema: myEnteredAuctionsV1ResponseSchema },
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

export const myEnteredAuctionsV1OperationRegistry = createOperationRegistry([
  myEnteredAuctionsV1Operations.listMyEnteredAuctions,
] as const);

export type MyEnteredAuctionsQuery = z.output<typeof myEnteredAuctionsQuerySchema>;

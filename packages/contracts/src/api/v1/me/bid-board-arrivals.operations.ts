/** @module 책임: v1 넣을 공고 바뀐 줄(`listMyBidBoardArrivals`)의 semantic route·query·상태별 schema를 소유한다. */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { defineOperation } from "../../operation";
import { bidBoardConditionQuerySchema } from "./bid-board-conditions.query";
import { myBidBoardArrivalsV1ResponseSchema } from "./bid-board-arrivals.response";

/**
 * 목록 operation에 `since`를 더하지 않고 새 operation으로 둔다 — 응답 key를 더하면 옛 web이 깨진다(ADR 0121). 조건은 목록과 같은 object라
 * 조건 밖의 새 줄은 오지 않는다. `sinceBuildId`는 화면이 마지막으로 맞춘 활성 열린 공고 build다(수집 표지의 `visible.openAuctionBuildId`).
 */
export const myBidBoardArrivalsQuerySchema = bidBoardConditionQuerySchema.safeExtend({
  sinceBuildId: positiveBigintTextSchema,
}).meta({ id: "MyBidBoardArrivalsQuery" });

export const myBidBoardArrivalsV1Operations = {
  listMyBidBoardArrivals: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["bid-board", "arrivals"] },
    operationId: "listMyBidBoardArrivals",
    implementationOwner: "server",
    summary: "보낸 열린 공고 build에 없고 지금 활성 build에 있는, 조건 안의 넣을 공고 id와 처음 보인 시각을 조회한다. 비교할 수 없으면 다시 읽기를 낸다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: myBidBoardArrivalsQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "바뀐 줄 조회 성공", schema: myBidBoardArrivalsV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "요청 계정의 사업장이 아닌 `businessId`, 신뢰하지 않는 Origin 또는 계정 초기화 미완료", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export type MyBidBoardArrivalsQuery = z.output<typeof myBidBoardArrivalsQuerySchema>;

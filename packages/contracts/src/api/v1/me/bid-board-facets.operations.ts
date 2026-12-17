/** @module 책임: v1 넣을 공고 조건 건수(`getMyBidBoardFacets`)의 semantic route·query·상태별 schema를 소유한다. */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { defineOperation } from "../../operation";
import { bidBoardConditionQuerySchema } from "./bid-board-conditions.query";
import { myBidBoardFacetsV1ResponseSchema } from "./bid-board-facets.response";

/**
 * 목록 응답에 넣지 않고 따로 둔다. 목록에 넣으면 쪽마다 같은 집계를 다시 하고, 숫자는 조건 판을 열 때만 필요하다. 범위는 계정 사업장의
 * 지역이고(관심 지역 갈래는 옮기는 중이라 받지 않는다), 조건은 목록과 같은 object다. 사업장 소유 확인도 목록과 같다.
 */
export const myBidBoardFacetsV1Operations = {
  getMyBidBoardFacets: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["bid-board", "facets"] },
    operationId: "getMyBidBoardFacets",
    implementationOwner: "server",
    summary: "넣을 공고 조건 판의 사업장·참가제한지역·품목·마감 칩마다, 그 축만 뺀 나머지 조건 아래 걸리는 열린 공고 수를 조회한다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: bidBoardConditionQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조건 건수 조회 성공", schema: myBidBoardFacetsV1ResponseSchema },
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

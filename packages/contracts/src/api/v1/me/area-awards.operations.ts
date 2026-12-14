/** @module 책임: 결과 화면 `내 지역 다른 공고`(`listMyAreaAwards`) operation의 semantic route·query·상태별 schema를 소유한다. */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { myAreaAwardsV1ResponseSchema } from "./area-awards.response";
import { bidBoardBusinessFilterSchema, bidBoardSearchSchema } from "./bid-board-conditions.query";

/**
 * 사업장을 보내지 않으면 계정의 활성 등록 사업장 전부다. 지역은 사업장의 참가제한지역에서 서버가 정한다 — 화면이 지역을 보내 남의 시장을
 * 펼치지 않는다. `cursor`는 앞 쪽 `nextCursor`(마지막 줄의 공고 id)이며 그 줄이 목록에서 사라졌으면 400이다.
 */
export const myAreaAwardsQuerySchema = z.strictObject({
  businessId: bidBoardBusinessFilterSchema.optional(),
  q: bidBoardSearchSchema.optional(),
  cursor: positiveBigintTextSchema.optional(),
}).meta({ id: "MyAreaAwardsQuery" });

/**
 * 지도 `낙찰 소식`의 `안 넣은 공고` 구역이 옮겨 온 자리다(#809). 줄은 mart가 아니라 장부가 쓰는 회차 사실 SQL로 읽는다(ADR 0106 결정 5).
 */
export const myAreaAwardsV1Operations = {
  listMyAreaAwards: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["area-awards"] },
    operationId: "listMyAreaAwards",
    implementationOwner: "server",
    summary: "고른 사업장들의 참가제한지역을 하나라도 포함한 지난 30일 낙찰 공고 중 계정이 넣지 않은 공고를 개찰 늦은 순 30줄씩 조회한다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: myAreaAwardsQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "내 지역 다른 공고 조회 성공", schema: myAreaAwardsV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않음 또는 `cursor`의 줄이 목록에 없음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "요청 계정의 사업장이 아닌 `businessId` 또는 계정 초기화 미완료", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myAreaAwardsV1OperationRegistry = createOperationRegistry([myAreaAwardsV1Operations.listMyAreaAwards] as const);

export type MyAreaAwardsQuery = z.output<typeof myAreaAwardsQuerySchema>;

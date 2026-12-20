/**
 * @module 책임: 결과 화면 기간 집계(`getMyResultPeriods`) operation의 semantic route·query·상태별 schema를 소유한다.
 */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { bidBoardBusinessFilterSchema } from "./bid-board-conditions.query";
import { myResultPeriodsV1ResponseSchema } from "./result-periods.response";

/** 사업장 조건이다. 보내지 않으면 계정의 활성 등록 사업장 전부이고, 하나라도 요청 계정의 것이 아니면 403이다(결과 장부와 같다). */
export const myResultPeriodsQuerySchema = z.strictObject({
  businessId: bidBoardBusinessFilterSchema.optional(),
}).meta({ id: "MyResultPeriodsQuery" });

/**
 * 결과 장부(`getMyAuctionLedger`)는 한 달씩 쪽으로 읽는다. 기간 단추의 달 격자·연도 목록·전체 기간 합계를 장부로 세면 100여 달을 따로 불러
 * web이 합치게 되므로 기간 집계를 따로 둔다. 셈은 장부와 같은 줄·같은 결과 말이라 같은 달이면 장부 결과 칩과 같은 숫자다.
 */
export const myResultPeriodsV1Operations = {
  getMyResultPeriods: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["result-periods"] },
    operationId: "getMyResultPeriods",
    implementationOwner: "server",
    summary: "계정의 고른 사업장들이 2017년 12월부터 넣은 공고를 달·해·전체 기간과 사업장마다 결과 갈래와 다시 계산한 값의 낙찰로 센다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: myResultPeriodsQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "기간 집계 조회 성공", schema: myResultPeriodsV1ResponseSchema },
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

export const myResultPeriodsV1OperationRegistry = createOperationRegistry([
  myResultPeriodsV1Operations.getMyResultPeriods,
] as const);

export type MyResultPeriodsQuery = z.output<typeof myResultPeriodsQuerySchema>;

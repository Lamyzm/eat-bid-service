/**
 * @module 책임: 공고 상세 eatbid 줄이 읽는 기준 사업장의 공고별 다시 계산한 값 operation(`getMyAuctionReplayValues`)의 semantic route·query·
 * 상태별 schema를 소유한다.
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { maxMyAuctionReplayValueAuctions, myAuctionReplayValuesV1ResponseSchema } from "./auction-replay-values.response";

/**
 * 기준 사업장 하나와 공고 id 목록이다. 공고는 한 값도 배열로 편다. 사업장은 요청 계정의 활성 등록 사업장이어야 하며, 아니면 있는지 없는지와
 * 상관없이 403이다 — 남의 사업장 id로 그 업체의 재생 값이 새지 않게 한다.
 */
export const myAuctionReplayValuesQuerySchema = z.strictObject({
  businessId: positiveBigintTextSchema,
  auctionId: z.preprocess(
    (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
    z.array(positiveBigintTextSchema).min(1).max(maxMyAuctionReplayValueAuctions),
  ),
}).meta({ id: "MyAuctionReplayValuesQuery" });

/**
 * 회차 명단 operation은 pod 하나가 로그인한 모든 요청에 나눠 주는 캐시라 계정 값을 실을 수 없다(ADR 0129 결정 3). 그래서 기준 사업장의 재생
 * 값만 이 `/me` operation이 따로 낸다. 값의 정의는 장부 `include=replay`와 같다(ADR 0128 결정 3, PDR-0034) — 그 개찰 달의 이번 달 선정 모델
 * 값, 없으면 그 업체 B0 값, 하한 90%가 아니면 드리지 않는 값이다.
 */
export const myAuctionReplayValuesV1Operations = {
  getMyAuctionReplayValues: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["auction-replay-values"] },
    operationId: "getMyAuctionReplayValues",
    implementationOwner: "server",
    summary: "기준 사업장 하나가 고른 공고마다 지금 방식으로 다시 계산한 eatbid 값을 장부 `include=replay`와 같은 규칙으로 조회한다."
      + " 하한 90%가 아닌 공고는 `not-offered`, 값이 없으면 `not-computed`다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: myAuctionReplayValuesQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공", schema: myAuctionReplayValuesV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않음(사업장 id가 없거나 둘 이상, 공고 id가 없거나 상한을 넘음)", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "요청 계정의 사업장이 아닌 `businessId` 또는 계정 초기화 미완료", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myAuctionReplayValuesV1OperationRegistry = createOperationRegistry([
  myAuctionReplayValuesV1Operations.getMyAuctionReplayValues,
] as const);

export type MyAuctionReplayValuesQuery = z.output<typeof myAuctionReplayValuesQuerySchema>;

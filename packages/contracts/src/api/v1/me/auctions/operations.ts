/**
 * @module 책임: 공고 하나의 개인 칸 operation 셋 — 사업장마다 값 칸(`getMyAuctionBidValues`), 사업장마다 결과(`getMyAuctionOutcome`), 값 받기
 * (`receiveMyAuctionValues`) — 의 semantic route·상태별 schema를 소유한다.
 */
import { z } from "zod";

import { auctionIdPathSchema } from "../../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../../operation";
import { myAuctionBidValuesV1ResponseSchema } from "./bid-values.response";
import { myAuctionOutcomeV1ResponseSchema } from "./outcome.response";
import { receiveMyAuctionValuesCommandSchema, receiveMyAuctionValuesV1ResponseSchema } from "./received-values.command";

const auctionPathSchema = z.strictObject({ auctionId: auctionIdPathSchema });

const problems = {
  400: { description: "공고 id가 유효하지 않음", schema: problemDetailsSchema },
  ...unauthenticatedProblemResponse,
  403: { description: "계정 초기화 미완료", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

/**
 * 공고 상세 값 칸에 더 실을 것이다. `value-models`는 사업장마다 이번 달 선정과 모델별 이 공고 값·최근 6개월 성적이다(ADR 0124). `not-opened`를 보내면 공고를
 * 열어야 정해지는 값의 칸을 `not-computed` 대신 `not-opened`로 받는다(ADR 0142). 보내지 않는
 * 옛 web은 query 없이 그대로 받는다. 이 값을 모르는 옛 server는 400을 내므로 web은 server가 먼저 배포된 뒤에 보낸다.
 */
export const myAuctionBidValuesQuerySchema = z.strictObject({
  include: z.preprocess(
    (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
    z.array(z.enum(["value-models", "not-opened"])).min(1).max(2),
  ).optional(),
}).optional().meta({ id: "MyAuctionBidValuesQuery" });

/**
 * 개찰된 공고의 내 결과에 더 실을 것이다. `before-pass`는 개찰 달에 이용권이 없던 사업장 줄의 이용권 전 값(줄의 `beforePass`)이다 — 지난 공고의
 * eatbid 값은 이용권과 상관없이 보인다(12-14 결정, #1150). `not-received`는 칸을 더하지 않고, 받아야 정해지는 값의 개찰 전 칸을 `not-computed` 대신
 * `not-received`로, 받은 값의 방식을 `received`로 받는다(ADR 0147). 보내지 않는 옛 web은 query 없이 그대로 받고, 이 값을 모르는 옛 server는 400을
 * 내므로 web은 server가 먼저 배포된 뒤에 보낸다.
 */
export const myAuctionOutcomeQuerySchema = z.strictObject({
  include: z.preprocess(
    (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
    z.array(z.enum(["before-pass", "before-opening", "not-received"])).min(1).max(3),
  ).optional(),
}).optional().meta({ id: "MyAuctionOutcomeQuery" });

/**
 * 공고 상세는 공개 사실 칸을 server에서 그리고 내 사업장 칸만 이 둘로 겹친다(06 §6.1). 사업장 하나씩 묻는 `getMyBusinessBidValue`를 업체
 * 10곳 계정이 열 번 부르지 않게 공고 하나에 계정의 사업장 전부를 한 번에 싣는다.
 */
export const myAuctionV1Operations = {
  getMyAuctionBidValues: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["auctions", pathParameter("auctionId"), "bid-values"] },
    operationId: "getMyAuctionBidValues",
    implementationOwner: "server",
    summary: "열린 공고 하나에 계정의 등록 사업장마다 받을 값 칸(넣을 공고와 같은 판정)을 한 번에 조회하고, 보인 값을 화면 장부에 남긴다."
      + " 열린 공고가 아니면 그 상태로 낸다.",
    tags: ["내 계정과 조건"],
    pathSchema: auctionPathSchema,
    querySchema: myAuctionBidValuesQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 열린 공고가 아니면 `not-open`이다", schema: myAuctionBidValuesV1ResponseSchema },
    },
    problemResponses: problems,
  }),
  getMyAuctionOutcome: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["auctions", pathParameter("auctionId"), "outcome"] },
    operationId: "getMyAuctionOutcome",
    implementationOwner: "server",
    summary: "개찰된 공고 하나에서 계정의 등록 사업장마다 넣은 값·결과 말·개찰 순위·낙찰 값과의 차이·그때 받은 eatbid 값을 조회한다."
      + " 개찰 20분 전·명단을 받기 전에는 결과를 싣지 않는다.",
    tags: ["내 계정과 조건"],
    pathSchema: auctionPathSchema,
    querySchema: myAuctionOutcomeQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 개찰 전·명단 대기면 그 상태를 싣는다", schema: myAuctionOutcomeV1ResponseSchema },
    },
    problemResponses: {
      ...problems,
      404: { description: "공고를 찾을 수 없음", schema: problemDetailsSchema },
    },
  }),
  // 조회가 값을 정하지 않게 받기를 따로 둔다(ADR 0147). 상태를 바꾸므로 Origin 검사를 받는다(ADR 0032 §9).
  receiveMyAuctionValues: defineOperation({
    method: "post",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["auctions", pathParameter("auctionId"), "received-values"] },
    operationId: "receiveMyAuctionValues",
    implementationOwner: "server",
    summary: "열린 공고 하나에서 고른 등록 사업장이 받을 값을 정한다. 이미 받은 사업장은 받은 값 그대로다."
      + " 값은 싣지 않고 사업장마다 받았는지만 알린다. 열린 공고가 아니면 그 상태로 낸다.",
    tags: ["내 계정과 조건"],
    pathSchema: auctionPathSchema,
    querySchema: z.undefined(),
    bodySchema: receiveMyAuctionValuesCommandSchema,
    successResponses: {
      200: { description: "받기를 마침. 열린 공고가 아니면 `not-open`이다", schema: receiveMyAuctionValuesV1ResponseSchema },
    },
    problemResponses: {
      ...problems,
      400: { description: "공고 id나 사업장 목록이 유효하지 않음", schema: problemDetailsSchema },
      403: { description: "신뢰하지 않는 Origin, 계정 초기화 미완료 또는 남의 워크스페이스 사업장", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myAuctionV1OperationRegistry = createOperationRegistry([
  myAuctionV1Operations.getMyAuctionBidValues,
  myAuctionV1Operations.getMyAuctionOutcome,
  myAuctionV1Operations.receiveMyAuctionValues,
] as const);

export type MyAuctionBidValuesQuery = z.infer<typeof myAuctionBidValuesQuerySchema>;
export type MyAuctionOutcomeQuery = z.infer<typeof myAuctionOutcomeQuerySchema>;

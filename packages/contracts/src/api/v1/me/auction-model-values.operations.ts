/**
 * @module 책임: 공고 상세가 읽는 고른 사업장들의 공고마다 값 방식별 지난 값 operation(`getMyAuctionModelValues`)의 semantic route·query·
 * 상태별 schema를 소유한다.
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import {
  maxMyAuctionModelValueAuctions,
  maxMyAuctionModelValueBusinesses,
  maxMyAuctionModelValueModels,
  myAuctionModelValuesV1ResponseSchema,
} from "./auction-model-values.response";
import { valueModelIdSchema } from "./value-models.response";

/** query 한 값도 배열로 편다. 같은 이름을 거듭 보내는 꼴(`?businessId=1&businessId=2`)과 한 번 보내는 꼴을 같게 받는다. */
const repeated = <Item extends z.ZodType>(item: Item, max: number) => z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(item).min(1).max(max),
);

/**
 * 사업장 id 목록, 공고 id 목록, 방식 id 목록(없으면 이 서버가 값을 내는 방식 전부 — 값 모델 장부의 K2·V6·B0와 전국 규칙 `national`)이다. 사업장은 모두 요청 계정의 활성 등록 사업장이어야 하며, 하나라도
 * 아니면 있는지 없는지와 상관없이 403이다 — 남의 사업장 id로 그 업체의 재생 값이나 우리 고객인지가 새지 않게 한다(PDR-0032 결정 7).
 * 방식 id는 형식만 본다. 모델이 늘거나 빠져도 옛 web이 400을 받지 않게 하려는 것이고, 모르는 id는 응답 `modelIds`에서 빠진다(ADR 0114 결정 1).
 */
/**
 * 응답에 덧붙일 칸이다. 이미 있던 응답에 key를 바로 더하면 배포 중 옛 web·새 server가 섞일 때 한쪽이 응답을 거부하므로 묻는 요청에만 싣는다
 * (`time-and-value-contracts.md` §7).
 * - `replay-outcome` 방식 값마다 재생 낙찰(`won`)과 실제 하한 아래 여부(`belowFloor`)(#1241, 상세 `eatbid 값이었다면` 펼침).
 */
export const MY_AUCTION_MODEL_VALUE_INCLUDES = ["replay-outcome"] as const;

export const myAuctionModelValuesQuerySchema = z.strictObject({
  businessId: repeated(positiveBigintTextSchema, maxMyAuctionModelValueBusinesses),
  auctionId: repeated(positiveBigintTextSchema, maxMyAuctionModelValueAuctions),
  modelId: repeated(valueModelIdSchema, maxMyAuctionModelValueModels).optional(),
  include: repeated(z.enum(MY_AUCTION_MODEL_VALUE_INCLUDES), MY_AUCTION_MODEL_VALUE_INCLUDES.length).optional(),
}).meta({ id: "MyAuctionModelValuesQuery" });

/**
 * 상세의 `eatbid 추천 ▾` 겹쳐 보기와 고른 사업장마다의 eatbid 줄이 쓰는 `/me` 읽기다. 회차 명단 operation은 로그인한 모든 요청에 나눠 주는
 * 캐시라 계정 값을 실을 수 없다(ADR 0129 결정 3). `getMyAuctionReplayValues`(사업장 하나·선정 값 하나)를 넓히지 않고 따로 둔 까닭은 입력
 * 단위(사업장 여럿·방식 여럿)와 응답 꼴(사업장 × 공고 × 방식)이 달라서다. eatbid 추천 값은 그 operation과 같은 규칙·같은 build로 고른다.
 */
export const myAuctionModelValuesV1Operations = {
  getMyAuctionModelValues: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["auction-model-values"] },
    operationId: "getMyAuctionModelValues",
    implementationOwner: "server",
    summary: "고른 사업장들의 공고마다 값 방식별 지난 값(기초금액 대비 %)과 eatbid 추천 값, 그 달의 이번 달 선정 방식을 조회한다."
      + " 하한 90%가 아닌 공고는 `not-offered`, 값이 없으면 `not-computed`다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: myAuctionModelValuesQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공", schema: myAuctionModelValuesV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않음(사업장·공고 id가 없거나 상한을 넘음, 방식 id 형식이 틀림)", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "요청 계정의 사업장이 아닌 `businessId`가 있음 또는 계정 초기화 미완료", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myAuctionModelValuesV1OperationRegistry = createOperationRegistry([
  myAuctionModelValuesV1Operations.getMyAuctionModelValues,
] as const);

export type MyAuctionModelValuesQuery = z.output<typeof myAuctionModelValuesQuerySchema>;

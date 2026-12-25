/** @module 책임: v1 오늘 투찰 한 장 operation의 semantic route·query·상태별 schema를 소유한다. */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { myBidBoardArrivalsV1Operations } from "./bid-board-arrivals.operations";
import { bidBoardConditionQuerySchema } from "./bid-board-conditions.query";
import { myBidBoardFacetsV1Operations } from "./bid-board-facets.operations";
import { myBidBoardV1ResponseSchema } from "./bid-board.response";

/**
 * 응답에 더 실을 칸이다. 하나만 보낸 옛 web(`include=morning-habit`)도 그대로 받도록 홑값을 목록으로 펴서 읽는다 — 아침 갱신과
 * 학습 맞춤을 한 요청에 함께 받아야 화면이 두 번 부르지 않는다. `amount-access`는 줄마다 금액을 받는지와 받지 않는 까닭이다
 * (ADR 0071 결정 9). `business-values`는 사업장마다 서버가 고른 값 한 칸이다(#533). `firm-cell`은 운영자 둘러보기(`firm`)에서 그 업체가
 * 고객으로 받을 값 칸 하나다(#963). `value-models`는 사업장마다 이번 달 선정과 모델별 값·성적이다(ADR 0124). `not-opened`는 칸을 더하지 않고, 공고를
 * 열어야 정해지는 값의 칸을 `not-computed` 대신 `not-opened`로 받는다(ADR 0142). `business-values` 칸은 늘 `not-computed`다. `external-bid-id`는 확장이 eaT에서 그
 * 공고를 여는 데 쓰는 eaT 공고 id(`externalBidId`)다(#1446). 이 값을 모르는 옛 server는 400을 내므로 web은 server가 먼저 배포된 뒤에 보낸다.
 */
export const BID_BOARD_INCLUDES = [
  "morning-habit", "learned-pick", "amount-access", "business-values", "business-cells", "firm-cell", "value-models", "not-opened", "external-bid-id",
] as const;
export const bidBoardIncludeSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(z.enum(BID_BOARD_INCLUDES)).min(1).max(BID_BOARD_INCLUDES.length),
);

/** 바뀐 줄 다시 읽기에 한 번에 받는 공고 수의 상한이다. 바뀐 줄 읽기가 이보다 많으면 `reload`를 내므로 같은 수다. */
export const maxBidBoardRereadIds = 100;

/**
 * 바뀐 줄 다시 읽기다(`listMyBidBoardArrivals`가 준 id). 값 칸이 화면 장부(ADR 0062·0068)를 거치지 않고 새지 않게, 새 줄의 값도 이
 * 목록 읽기로만 받는다. 조건 밖이 된 id는 말없이 빠진다 — 그 사이 마감·취소된 공고다.
 */
export const bidBoardRereadIdsSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(positiveBigintTextSchema).min(1).max(maxBidBoardRereadIds),
);

/**
 * 지역 범위는 저장된 관심 지역이나 사업장 지역을 서버가 읽는다 — 화면이 보낸 지역으로 남의 시장을 펼치지 않게 하는 것은 조합 건수
 * operation과 같은 이유다. 조건(`bid-board-conditions.query.ts`)은 그 범위 안에서 좁히기만 한다. 마감 창의 끝은 받지 않고 칩(`due`)만
 * 받는다 — 창은 서버 clock 하나로 정해야 화면마다 다른 날을 보지 않는다.
 */
export const myBidBoardQuerySchema = bidBoardConditionQuerySchema.safeExtend({
  // 아침 갱신·학습 맞춤은 요청할 때만 싣는다(응답 key 추가가 배포 중 옛 web을 깨지 않게). 이 값을 모르는 옛 server는 400을
  // 내므로 web은 server가 먼저 배포된 뒤에 보낸다(ADR 0067·0076).
  include: bidBoardIncludeSchema.optional(),
  // 운영자가 업체 하나를 둘러볼 때만 준다(#251). 등록 사업장과 관심 지역 대신 그 업체 하나와 그 업체가 넣은 지역으로 그린다.
  // 이 query를 모르는 옛 server는 400을 내므로 web은 server가 먼저 배포된 뒤에 보낸다(ADR 0067과 같은 순서).
  firm: positiveBigintTextSchema.optional(),
  // 목록 지역을 관심 지역 대신 계정 사업장에서 정한다(#222 사용자 결정, #419). 사업장마다 지난 투찰의 eaT 참가제한지역 코드, 없으면
  // 운영자가 정한 지역이다. 옛 web을 지키려고 opt-in이고, web이 옮긴 뒤 기본이 되면 이 query와 관심 지역 갈래를 함께 지운다. 이
  // query를 모르는 옛 server는 400을 내므로 web은 server가 먼저 배포된 뒤에 보낸다(ADR 0067과 같은 순서).
  areaBasis: z.literal("business").optional(),
  // 사업장·참가제한지역 조건(`businessId`·`eligibilityAreaId`)과 `business-cells`는 사업장 지역 기준에서만 뜻이 있어 `areaBasis=business`와만
  // 받는다. 둘러보기(`firm`)와 함께 오면 400이다. 거꾸로 `firm-cell`은 둘러보기에서만 받는다.
  ids: bidBoardRereadIdsSchema.optional(),
  // 쪽 나눔이다. 보낸 요청에만 응답 `page`를 싣고 줄을 마감 순 100줄로 끊는다(응답 key 추가가 옛 web을 깨지 않게 opt-in). `cursor`는 앞
  // 쪽 `page.nextCursor`이며 그 공고가 활성 build에서 사라졌으면 400이다 — 빈 쪽으로 위장하면 "끝"과 "목록이 바뀜"을 가르지 못한다.
  page: z.literal("deadline-groups").optional(),
  cursor: positiveBigintTextSchema.optional(),
}).meta({ id: "MyBidBoardQuery" });

export const myBidBoardV1Operations = {
  getMyBidBoard: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["bid-board"] },
    operationId: "getMyBidBoard",
    implementationOwner: "server",
    summary: "관심 지역(또는 요청하면 계정 사업장의 지난 투찰 참가제한지역)의 30일 안 마감 하한율 90·88 공고마다 이번 달 맞춤과 전국 공식 금액을 한 번에 낸다."
      + " 요청하면 학습 맞춤 금액도 싣는다. 금액은 그 공고를 맡은 시장 자리의 워크스페이스에만 싣고 나머지 줄은 공고만 낸다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: myBidBoardQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "오늘 투찰 조회 성공", schema: myBidBoardV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않거나, 함께 올 수 없는 조건이거나, 쪽 cursor가 활성 build에 없음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: {
        description: "업체 둘러보기(`firm`)에 운영자 권한 없음, 요청 계정의 사업장이 아닌 `businessId`, 신뢰하지 않는 Origin 또는 계정 초기화 미완료",
        schema: problemDetailsSchema,
      },
      404: { description: "둘러볼 업체(`firm`)가 없음", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myBidBoardV1OperationRegistry = createOperationRegistry([
  myBidBoardV1Operations.getMyBidBoard,
  myBidBoardFacetsV1Operations.getMyBidBoardFacets,
  myBidBoardArrivalsV1Operations.listMyBidBoardArrivals,
] as const);

export type MyBidBoardQuery = z.output<typeof myBidBoardQuerySchema>;

/** @module 책임: v1 오늘 투찰 한 장 operation의 semantic route·query·상태별 schema를 소유한다. */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { itemsFilterSchema, itemUnknownFilterSchema } from "../auctions/list-open-auctions.query";
import { myBidBoardV1ResponseSchema } from "./bid-board.response";

/**
 * 응답에 더 실을 칸이다. 하나만 보낸 옛 web(`include=morning-habit`)도 그대로 받도록 홑값을 목록으로 펴서 읽는다 — 아침 갱신과
 * 학습 맞춤을 한 요청에 함께 받아야 화면이 두 번 부르지 않는다. `amount-access`는 줄마다 금액을 받는지와 받지 않는 까닭이다
 * (ADR 0071 결정 9). `business-values`는 사업장마다 서버가 고른 값 한 칸이다(#533). 이 값을 모르는 옛 server는 400을 내므로 web은
 * server가 먼저 배포된 뒤에 보낸다.
 */
export const bidBoardIncludeSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(z.enum(["morning-habit", "learned-pick", "amount-access", "business-values"])).min(1).max(4),
);

/**
 * 품목만 받는다. 지역은 저장된 관심 지역이나 사업장 지역을 서버가 읽는다 — 화면이 보낸 지역으로 남의 시장을 펼치지 않게 하는 것은 조합 건수
 * operation과 같은 이유다. 마감 창도 받지 않는다. 창(열린 공고 전부)은 서버 clock 하나로 정해야 화면마다 다른 날을 보지 않는다.
 */
export const myBidBoardQuerySchema = z.strictObject({
  items: itemsFilterSchema.optional(),
  itemUnknown: itemUnknownFilterSchema.optional(),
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
      400: { description: "query가 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "업체 둘러보기(`firm`)에 운영자 권한 없음, 신뢰하지 않는 Origin 또는 계정 초기화 미완료", schema: problemDetailsSchema },
      404: { description: "둘러볼 업체(`firm`)가 없음", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myBidBoardV1OperationRegistry = createOperationRegistry([
  myBidBoardV1Operations.getMyBidBoard,
] as const);

export type MyBidBoardQuery = z.output<typeof myBidBoardQuerySchema>;

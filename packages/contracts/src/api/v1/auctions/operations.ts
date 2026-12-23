/** @module 책임: v1 공고 조회·열린 목록·회차 명단·추천 투찰가의 semantic route와 상태별 공개 schema 계약을 소유한다. */
import { z } from "zod";

import { auctionIdPathSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import { auctionV1ResponseSchema } from "./get-auction.response";

/** 공고 하나에 더 실을 것이다. `rebid`는 이 회차를 잇는 재공고다(#1245). 보내지 않는 옛 web은 query 없이 그대로 받는다. */
const findAuctionQuerySchema = z.strictObject({
  include: z.literal("rebid").optional(),
}).optional().meta({ id: "FindAuctionQuery" });
import { auctionBidPositionQuerySchema } from "./get-auction-bid-position.query";
import { auctionBidPositionV1ResponseSchema } from "./get-auction-bid-position.response";
import { auctionItemCellsQuerySchema } from "./get-auction-item-cells.query";
import { auctionItemCellsV1ResponseSchema } from "./get-auction-item-cells.response";
import { auctionRosterV1ResponseSchema } from "./get-auction-roster.response";
import { auctionRosterQuerySchema } from "./get-auction-roster.query";
import { DEFAULT_OPEN_AUCTION_LIMIT, openAuctionListQuerySchema } from "./list-open-auctions.query";
import { openAuctionListV1ResponseSchema } from "./list-open-auctions.response";
import { openAuctionSummaryQuerySchema } from "./summarize-open-auctions.query";
import { openAuctionSummaryV1ResponseSchema } from "./summarize-open-auctions.response";

/**
 * 공고 read는 전부 로그인 뒤에만 열린다. eatbid는 공개 화면이 없는 업무 도구이고, 그 판정의 권위는
 * Nest guard다. 추천 투찰가를 뺀 operation은 요구 수준이 `provider_session`이라 403을 내지 않는다. 세션은
 * 있는데 app 계정 초기화가 아직 끝나지 않은 사용자도 공고 판단 재료는 읽을 수 있어야 하기 때문이다(ADR 0032 §5).
 */
export const auctionV1Operations = {
  roster: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "auctions", segments: [pathParameter("auctionId"), "roster"] },
    operationId: "getAuctionRoster",
    implementationOwner: "server",
    summary: "공고 회차의 실제 참여 명단을 조회한다",
    tags: ["공고와 분석"],
    pathSchema: z.strictObject({ auctionId: auctionIdPathSchema }),
    querySchema: auctionRosterQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "관측 명단 또는 미관측 상태", schema: auctionRosterV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "공고 또는 revision ID가 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      404: { description: "공고와 일치하는 revision을 찾을 수 없음", schema: problemDetailsSchema },
      500: { description: "명단 무결성 또는 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
  // 목록에는 "없는 자원"이 없어 404를 두지 않는다. cursor가 활성 build에 없을 때만 400이며, 남의
  // cursor·사라진 cursor를 빈 페이지로 위장하면 호출자가 "끝"과 "잘못된 요청"을 구분하지 못한다.
  listOpen: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "auctions", segments: [] },
    operationId: "listOpenAuctions",
    implementationOwner: "server",
    summary: "열린 공고를 마감 임박 순으로 조회한다",
    tags: ["공고와 분석"],
    pathSchema: z.strictObject({}),
    querySchema: openAuctionListQuerySchema.default({ state: "open", limit: DEFAULT_OPEN_AUCTION_LIMIT }),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "열린 공고 목록 조회 성공", schema: openAuctionListV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
  /**
   * 목록과 나누는 이유는 **세는 범위가 다르기** 때문이다. 목록은 `limit`으로 끊기고 요약은 필터를
   * 만족하는 전체를 센다. 한 응답에 합치면 페이지를 넘길 때마다 같은 합계를 다시 계산하고, 2페이지에서
   * 합계가 달라 보이는 사고가 난다.
   *
   * 반대로 세는 자리마다 endpoint를 두지도 않는다. 탭 셋·달력 칸·축 줄 건수·묶음 머리·0건 화면이 모두
   * **같은 집합을 다르게 센 것**이라 한 번의 스캔으로 함께 나온다. 나누면 화면 하나가 조회를 일곱 번
   * 하고 그 일곱이 서로 다른 시각을 볼 수 있다.
   */
  summarizeOpen: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "auctions", segments: ["summary"] },
    operationId: "summarizeOpenAuctions",
    implementationOwner: "server",
    summary: "열린 공고를 같은 필터 위에서 세어 탭·달력·조건 줄이 쓰는 수를 한 번에 낸다",
    tags: ["공고와 분석"],
    pathSchema: z.strictObject({}),
    querySchema: openAuctionSummaryQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "열린 공고 요약 조회 성공", schema: openAuctionSummaryV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
  /**
   * 추천 투찰가는 그 공고를 맡은 시장 자리의 워크스페이스만 본다(ADR 0071 결정 9). 이 operation만 요구 수준이 app 계정(principal)이고
   * 응답 전체가 금액이라, 맡지 않은 워크스페이스는 모양을 바꾸지 않고 `FORBIDDEN` 403을 받는다. Problem code를 새로 더하지 않는 것은
   * 옛 web이 모르는 code의 오류 본문을 거부하기 때문이다. 공고 조회와 나누는 이유도 같다 — 같은 응답에 섞으면 배정에 따라 공고 응답
   * 모양이 갈라진다.
   */
  bidPosition: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "auctions", segments: [pathParameter("auctionId"), "bid-position"] },
    operationId: "getAuctionBidPosition",
    implementationOwner: "server",
    summary: "공고 회차의 추천 투찰가를 규칙 버전·검증 표본과 함께 조회한다",
    tags: ["공고와 분석"],
    pathSchema: z.strictObject({ auctionId: auctionIdPathSchema }),
    querySchema: auctionBidPositionQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "추천 투찰가 또는 규칙 적용 밖 사유", schema: auctionBidPositionV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "공고 ID나 query가 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: {
        description: "계정 초기화 미완료, 또는 이 워크스페이스의 시장 자리가 그 공고를 맡지 않음",
        schema: problemDetailsSchema,
      },
      404: { description: "공고를 찾을 수 없음", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
  /**
   * 공고 상세의 "비슷한 공고의 낙찰 값" 판이다(#499). 같은 참가제한지역·같은 하한율·직전 석 달 개찰 공고를 품목 원자 집합(칸)으로 나눠
   * 낙찰 값 분포를 센다. 칸은 서버가 정한다 — 웹이 칸을 다시 짜면 화면과 운영 숫자가 갈라진다. 다른 업체는 이름도 id도 싣지 않는다.
   * 시장 조회라 요구 수준은 다른 공고 read와 같은 `provider_session`이다.
   */
  itemCells: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "auctions", segments: [pathParameter("auctionId"), "item-cells"] },
    operationId: "getAuctionItemCells",
    implementationOwner: "server",
    summary: "공고의 비교 층(학교 직전 12달, 같은 참가제한지역·하한율 직전 석 달 공고를 품목 원자 집합으로 나눈 칸)의 공고 수·참여·기초금액을 조회한다",
    tags: ["공고와 분석"],
    pathSchema: z.strictObject({ auctionId: auctionIdPathSchema }),
    querySchema: auctionItemCellsQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "학교 층과 칸 요약, 또는 칸을 정할 수 없는 사유", schema: auctionItemCellsV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "공고 ID가 유효하지 않거나 고른 지역이 이 공고의 참가제한지역이 아님", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      404: { description: "공고를 찾을 수 없음", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
  find: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "auctions", segments: [pathParameter("auctionId")] },
    operationId: "findAuction",
    implementationOwner: "server",
    summary: "정규화된 공고를 조회한다. include=rebid면 이 회차를 잇는 재공고(없으면 null)를 함께 싣는다.",
    tags: ["공고와 분석"],
    pathSchema: z.strictObject({ auctionId: auctionIdPathSchema }),
    querySchema: findAuctionQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "정규화된 공고 조회 성공", schema: auctionV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "공고 ID가 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      404: { description: "공고를 찾을 수 없음", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

// `auctions/summary`가 `auctions/{auctionId}`보다 앞이다. 뒤에 두면 고정 segment가 path parameter에
// 먹혀 요약 요청이 "summary라는 id의 공고"를 찾는 요청이 된다.
export const auctionV1OperationRegistry = createOperationRegistry([
  auctionV1Operations.roster,
  auctionV1Operations.bidPosition,
  auctionV1Operations.itemCells,
  auctionV1Operations.listOpen,
  auctionV1Operations.summarizeOpen,
  auctionV1Operations.find,
] as const);

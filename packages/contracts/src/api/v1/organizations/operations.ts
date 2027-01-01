/**
 * @module 책임: 학교(구매기관) 상세의 operation — 공개 머리·요약, 자주 넣는 업체, 지난 낙찰 점, 지난 회차, 처음 회차부터의 값과 개인 성적·넣은 값 — 의
 * semantic route·입력·상태별 schema를 소유한다.
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import { awardPointsQuerySchema, awardPointsV1ResponseSchema } from "../analysis";
import { organizationBiddersV1ResponseSchema } from "./bidders.response";
import { myOrganizationRecordV1ResponseSchema } from "./my-record.response";
import { organizationProfileV1ResponseSchema } from "./profile.response";
import { myOrganizationBidsV1ResponseSchema, organizationRoundHistoryV1ResponseSchema } from "./round-history.response";
import { organizationBiddersQuerySchema, organizationRoundHistoryQuerySchema, organizationRoundsQuerySchema } from "./rounds.query";
import { organizationRoundsV1ResponseSchema } from "./rounds.response";

/** 기관은 `core.organization`의 숫자 id다. 이름·기관 코드 문자열은 받지 않는다(AGENTS 2). */
const organizationPathSchema = z.strictObject({ organizationId: positiveBigintTextSchema });

const publicProblems = {
  400: { description: "기관 id나 query가 유효하지 않음", schema: problemDetailsSchema },
  ...unauthenticatedProblemResponse,
  404: { description: "기관을 찾을 수 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
} as const;

/**
 * 학교 상세의 공개 사실 칸이다(06 §6.2). eaT가 공개한 공고·명단에서 센 것이라 계정 몫이 없고 로그인만 묻는다. 고객 배정·eatbid 값은
 * 어디에도 싣지 않는다(PDR-0032 결정 7). 내 사업장 칸은 `me` resource의 `getMyOrganizationRecord`가 겹친다.
 */
export const organizationDetailV1Operations = {
  getOrganizationProfile: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "organizations", segments: [pathParameter("organizationId")] },
    operationId: "getOrganizationProfile",
    implementationOwner: "server",
    summary: "구매기관 하나의 이름·유형, 지난 12달 공고의 참가제한지역과 공고 수·보통 참여·보통 기초금액을 근거 build와 함께 조회한다.",
    tags: ["공고와 분석"],
    pathSchema: organizationPathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 지난 12달 공고가 없으면 요약이 0이다", schema: organizationProfileV1ResponseSchema },
    },
    problemResponses: publicProblems,
  }),
  listOrganizationBidders: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "organizations", segments: [pathParameter("organizationId"), "bidders"] },
    operationId: "listOrganizationBidders",
    implementationOwner: "server",
    summary: "구매기관 하나의 지난 12달(또는 24달) 공고에 명단을 낸 업체마다 넣은 공고 수와 그중 낙찰 수를 넣은 횟수 순으로 조회한다."
      + " 품목으로 거르고, 하한 이상·미달 공고 수를 opt-in으로 더한다.",
    tags: ["공고와 분석"],
    pathSchema: organizationPathSchema,
    querySchema: organizationBiddersQuerySchema.optional(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 활성 build가 없거나 넣은 업체가 없으면 빈 목록이다", schema: organizationBiddersV1ResponseSchema },
    },
    problemResponses: publicProblems,
  }),
  /**
   * 학교 상세 지난 공고 판의 점과 조건 칸 건수다. 참가제한지역 낙찰 점(`listAreaAwardPoints`)과 같은 query·응답·조건 규칙을 기관 하나의 낙찰
   * 공고에 쓴다 — 칸 옆 숫자는 그 칸을 바꾸면 남는 건수(`ifToggled`)다(08 §8.6). 여러 지역에 함께 열린 공고도 한 점이다.
   */
  listOrganizationAwardPoints: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "organizations", segments: [pathParameter("organizationId"), "award-points"] },
    operationId: "listOrganizationAwardPoints",
    implementationOwner: "server",
    summary: "구매기관 하나에서 고른 기간(12달·6달)에 낙찰된 공고마다 개찰 시각·하한선 위 %p·기초금액을 점으로 내고,"
      + " 하한율·기초금액 비슷한 공고 조건과 기간 칸마다 그 칸을 바꾸면 남는 건수를 함께 싣는다.",
    tags: ["공고와 분석"],
    pathSchema: organizationPathSchema,
    querySchema: awardPointsQuerySchema.default({ period: "12m" }),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 활성 build가 없거나 낙찰 공고가 없으면 빈 점이며 meta가 기준 build를 말한다", schema: awardPointsV1ResponseSchema },
    },
    problemResponses: publicProblems,
  }),
  /**
   * 공고 상세 `이 학교 지난 낙찰`·`eatbid 값이었다면 낙찰`의 학교 회차다(#1245). 기관 장부는 내 업체가 넣은 공고만 줄로 싣지만 이 칸은 다른
   * 업체가 낙찰한 공고까지 학교 전체를 그린다. 첫 화면은 최근 12건의 명단 점만 받고, 명단 전체는 펼칠 때 `listAuctionRosters`로 읽는다.
   */
  listOrganizationRounds: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "organizations", segments: [pathParameter("organizationId"), "rounds"] },
    operationId: "listOrganizationRounds",
    implementationOwner: "server",
    summary: "구매기관 하나의 지난 24달(또는 12달) 회차마다 품목·하한·결과·낙찰 업체·참여 수를 개찰 늦은 순으로 내고(기간은 around로 한 시각의 앞뒤로 옮긴다),"
      + " 최근(또는 그 시각에 가까운) 회차의 명단 점(업체 id와 기초금액 대비 %)과 품목별 건수를 opt-in으로 싣는다.",
    tags: ["공고와 분석"],
    pathSchema: organizationPathSchema,
    querySchema: organizationRoundsQuerySchema.default({ period: "24m" }),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 활성 build가 없거나 창 안 회차가 없으면 빈 목록이며 meta가 기준 build를 말한다", schema: organizationRoundsV1ResponseSchema },
    },
    problemResponses: publicProblems,
  }),
  /**
   * 공고 상세 `지난 낙찰`을 펼쳤을 때만 부르는 전체 기간이다(#1612). `listOrganizationRounds`는 회차마다 명단을 세므로 기간을 늘리면 첫 화면이 함께 느려진다.
   * 이 조회는 차트에 찍을 값만 읽고, 고른 회차의 결과와 명단은 `listOrganizationRounds`와 `listAuctionRosters`가 낸다.
   */
  listOrganizationRoundHistory: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "organizations", segments: [pathParameter("organizationId"), "round-history"] },
    operationId: "listOrganizationRoundHistory",
    implementationOwner: "server",
    summary: "구매기관 하나의 처음 회차부터 지금까지 회차마다 공고 id, 개찰 시각, 기초금액 대비 낙찰값과 하한을 개찰 늦은 순으로 조회한다. 품목으로 거른다.",
    tags: ["공고와 분석"],
    pathSchema: organizationPathSchema,
    querySchema: organizationRoundHistoryQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 활성 build가 없거나 회차가 없으면 빈 목록이며 meta가 기준 build를 말한다", schema: organizationRoundHistoryV1ResponseSchema },
    },
    problemResponses: publicProblems,
  }),
} as const;

const personalProblems = {
  400: { description: "기관 id가 유효하지 않음", schema: problemDetailsSchema },
  ...unauthenticatedProblemResponse,
  403: { description: "계정 초기화 미완료", schema: problemDetailsSchema },
  404: { description: "기관을 찾을 수 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

/**
 * 학교 상세의 내 몫이다. 기관 장부와 같은 줄 규칙을 사업장마다 세는 개인 응답이라 `me` resource에 산다.
 */
export const myOrganizationV1Operations = {
  getMyOrganizationRecord: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["organizations", pathParameter("organizationId"), "record"] },
    operationId: "getMyOrganizationRecord",
    implementationOwner: "server",
    summary: "구매기관 하나의 지난 12달 공고에 내 워크스페이스 사업장마다 넣은 공고 수와 낙찰 수를 기관 장부와 같은 판정으로 조회한다.",
    tags: ["내 계정과 조건"],
    pathSchema: organizationPathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공", schema: myOrganizationRecordV1ResponseSchema },
    },
    problemResponses: personalProblems,
  }),
  /**
   * 전체 기간 차트에 얹는 내 값이다(#1612). 기관 장부(`getOrganizationAuctionLedger`)는 지난 12달만 싣고 줄마다 eatbid 값까지 계산해, 처음 회차부터의 넣은 값을
   * 읽을 조회가 없다.
   */
  listMyOrganizationBids: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["organizations", pathParameter("organizationId"), "bids"] },
    operationId: "listMyOrganizationBids",
    implementationOwner: "server",
    summary: "구매기관 하나의 처음 회차부터 지금까지 내 워크스페이스 사업장마다 넣은 공고 id와 기초금액 대비 넣은 값을 개찰 늦은 순으로 조회한다.",
    tags: ["내 계정과 조건"],
    pathSchema: organizationPathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 넣은 공고가 없는 사업장은 빈 목록이다", schema: myOrganizationBidsV1ResponseSchema },
    },
    problemResponses: personalProblems,
  }),
} as const;

export const organizationDetailV1OperationRegistry = createOperationRegistry([
  organizationDetailV1Operations.getOrganizationProfile,
  organizationDetailV1Operations.listOrganizationBidders,
  organizationDetailV1Operations.listOrganizationAwardPoints,
  organizationDetailV1Operations.listOrganizationRounds,
  organizationDetailV1Operations.listOrganizationRoundHistory,
] as const);

export const myOrganizationV1OperationRegistry = createOperationRegistry([
  myOrganizationV1Operations.getMyOrganizationRecord,
  myOrganizationV1Operations.listMyOrganizationBids,
] as const);

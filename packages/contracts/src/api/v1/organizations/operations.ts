/**
 * @module 책임: 학교(구매기관) 상세의 operation 넷 — 공개 머리·요약, 자주 넣는 업체, 지난 낙찰 점과 개인 성적 — 의 semantic route·입력·상태별
 * schema를 소유한다.
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import { awardPointsQuerySchema, awardPointsV1ResponseSchema } from "../analysis";
import { organizationBiddersV1ResponseSchema } from "./bidders.response";
import { myOrganizationRecordV1ResponseSchema } from "./my-record.response";
import { organizationProfileV1ResponseSchema } from "./profile.response";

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
    summary: "구매기관 하나의 지난 12달 공고에 명단을 낸 업체마다 넣은 공고 수와 그중 낙찰 수를 넣은 횟수 순으로 조회한다.",
    tags: ["공고와 분석"],
    pathSchema: organizationPathSchema,
    querySchema: z.undefined(),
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
    problemResponses: {
      400: { description: "기관 id가 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "계정 초기화 미완료", schema: problemDetailsSchema },
      404: { description: "기관을 찾을 수 없음", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const organizationDetailV1OperationRegistry = createOperationRegistry([
  organizationDetailV1Operations.getOrganizationProfile,
  organizationDetailV1Operations.listOrganizationBidders,
  organizationDetailV1Operations.listOrganizationAwardPoints,
] as const);

export const myOrganizationV1OperationRegistry = createOperationRegistry([
  myOrganizationV1Operations.getMyOrganizationRecord,
] as const);

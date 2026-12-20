/** @module 책임: 공고 장부 operation 둘(사업장별·기관별)의 semantic route·입력·상태별 schema를 소유한다. */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import { auctionLedgerV1ResponseSchema } from "./auction-ledger.response";

/** 덧붙일 칸 목록이다. 한 값도 배열로 편다(계정 장부 `include`와 같은 꼴). 같은 칸을 거듭 보내도 한 번으로 본다. */
function ledgerIncludeSchema<const Values extends readonly [string, ...string[]]>(values: Values) {
  return z.preprocess(
    (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
    z.array(z.enum(values)).min(1).max(values.length),
  );
}

/**
 * 창은 개찰 KST 달로 닫는다. 두 달을 모두 포함하며 12달을 넘기면 400이다 — 몇 년치를 한 번에 싣지 않는다.
 *
 * `include=before-pass`면 이용권이 없던 공고에 미리 낸 학습 맞춤 값(`beforePass`)을 싣는다 — 성적 화면이 이용권 전 달을 구분해 그린다
 * (#394). `include=report`는 그 위에 줄마다 낙찰방식(`awardMethod`)을 더한다 — 월별 보고가 셈할 공고를 낙찰방식 코드로 고른다
 * (PDR-0018 결정 1, #1147). 성적 화면이 둘을 함께 쓰므로 `report`가 `before-pass`를 품는다. `include=replay`는 줄마다 지금 방식으로
 * 다시 계산한 값(`replay`)과 근거 build(`basis.replayBuild`)를 싣는다(PDR-0034). 늘 실으면 배포 중 옛 web이 응답을 통째로 거부하므로
 * 켤 때만 받는다. 여러 칸을 함께 물으려면 `include`를 거듭 보낸다 — 한 값만 보내는 옛 web도 그대로 받는다.
 */
export const BUSINESS_AUCTION_LEDGER_INCLUDES = ["before-pass", "report", "replay"] as const;
export const businessAuctionLedgerQuerySchema = z.strictObject({
  fromMonth: kstMonthTextSchema,
  throughMonth: kstMonthTextSchema,
  include: ledgerIncludeSchema(BUSINESS_AUCTION_LEDGER_INCLUDES).optional(),
}).meta({ id: "BusinessAuctionLedgerQuery" });

/**
 * 기관별 장부의 덧붙일 칸이다. `include=winner`면 줄마다 낙찰 업체 이름(`winner`)을 싣는다 — 학교 화면의 지난 공고가 쓴다(#315).
 * `include=winner-party`면 이름에 업체 id(`winner.supplierPartyId`)까지 싣는다 — 학교 화면 낙찰 업체 판이 지난 공고 조건으로 거른
 * 공고를 업체마다 센다(#1119). `include=replay`는 사업장별 장부와 같은 다시 계산한 값이다 — 학교 화면 `이 학교에서 내 성적`이
 * 쓴다(PDR-0034). 명단을 한 번 더 읽어 무거우므로 켤 때만 받고, 늘 실으면 배포 중 옛 web이 응답을 통째로 거부한다.
 */
export const ORGANIZATION_AUCTION_LEDGER_INCLUDES = ["winner", "winner-party", "replay"] as const;
export const organizationAuctionLedgerQuerySchema = z.strictObject({
  include: ledgerIncludeSchema(ORGANIZATION_AUCTION_LEDGER_INCLUDES).optional(),
}).meta({ id: "OrganizationAuctionLedgerQuery" });

/** 기관별 장부가 싣는 창의 달 수다. 학교·공고 상세·확장 학교 줄이 밝히는 "지난 12달"이다. */
export const organizationAuctionLedgerMonths = 12;

const commonProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "계정 초기화 미완료 또는 남의 워크스페이스 사업장", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

/**
 * 결과·성적·공고 상세·학교·확장이 같은 공고를 같은 값으로 세도록 장부 한 줄(공고 × 사업장)을 한 곳에서 낸다(#307). 두 경로는 같은
 * 줄 규칙을 쓴다 — 사업장별은 그 사업장이 넣은 공고를, 기관별은 그 기관의 공고 전부를 내 워크스페이스의 원본 업체로 이어진 사업장마다
 * 싣는다. 같은 (공고, 사업장)은 어느 경로로 읽어도 같은 줄이다.
 */
export const auctionLedgerV1Operations = {
  getBusinessAuctionLedger: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["businesses", pathParameter("businessId"), "auction-ledger"] },
    operationId: "getBusinessAuctionLedger",
    implementationOwner: "server",
    summary: "등록 사업장 하나가 넣은 개찰 공고를 개찰 달 창으로 모아, 공고마다 하한·낙찰(하한 위 최저)·넣은 값·eatbid 값을 싣는다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.strictObject({ businessId: positiveBigintTextSchema }),
    querySchema: businessAuctionLedgerQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "장부 조회 성공", schema: auctionLedgerV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "사업장 id·달 창·덧붙일 칸이 유효하지 않음(시작이 끝보다 늦거나 12달을 넘음)", schema: problemDetailsSchema },
      ...commonProblems,
      404: { description: "등록된 사업장을 찾을 수 없음", schema: problemDetailsSchema },
    },
  }),
  getOrganizationAuctionLedger: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["organizations", pathParameter("organizationId"), "auction-ledger"] },
    operationId: "getOrganizationAuctionLedger",
    implementationOwner: "server",
    summary: "기관 하나의 지난 12달(이번 KST 달 포함) 개찰 공고를 내 워크스페이스 사업장마다 한 줄씩, 사업장별 장부와 같은 규칙으로 싣는다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.strictObject({ organizationId: positiveBigintTextSchema }),
    querySchema: organizationAuctionLedgerQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "장부 조회 성공", schema: auctionLedgerV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "기관 id나 덧붙일 칸이 유효하지 않음", schema: problemDetailsSchema },
      ...commonProblems,
      404: { description: "기관을 찾을 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const auctionLedgerV1OperationRegistry = createOperationRegistry([
  auctionLedgerV1Operations.getBusinessAuctionLedger,
  auctionLedgerV1Operations.getOrganizationAuctionLedger,
] as const);

export type BusinessAuctionLedgerQuery = z.output<typeof businessAuctionLedgerQuerySchema>;
export type OrganizationAuctionLedgerQuery = z.output<typeof organizationAuctionLedgerQuerySchema>;

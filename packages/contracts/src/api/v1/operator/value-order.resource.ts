/**
 * @module 책임: 운영자가 보는 값 배정 순서의 공개 표현 — 달과 지역으로 좁힌 사업장·지역 집계와, 공고 하나에서 사업장마다 받은 값·기대·결과 — 을
 * 소유한다(#1395).
 *
 * 순서와 기대 차이는 운영자 응답에만 싣는다. 고객 화면의 응답은 이 schema를 가져다 쓰지 않는다(ADR 0142).
 */
import { z } from "zod";

import { businessNumberTextSchema } from "../../../atoms/business-number";
import { kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { ratioTextSchema } from "../../../atoms/decimal";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { eligibilityAreaSchema } from "../../../values/eligibility-area";
import { moneyWireSchema } from "../../../values/money";
import { auctionLedgerValueSchema } from "../me/auction-ledger.response";
import { operatorCustomerNameSchema } from "./customer.resource";

/** 공고 목록 한 번에 싣는 상한이다. */
export const maxOperatorValueOrderNotices = 50;

/** 달은 공고에서 그 고객의 첫 값이 나간 KST 달이다. 없으면 이번 달이다. */
export const operatorValueOrderBoardQuerySchema = z.strictObject({
  month: kstMonthTextSchema.optional(),
  areaId: positiveBigintTextSchema.optional(),
}).meta({ id: "OperatorValueOrderBoardQuery" });

export const operatorValueOrderNoticesQuerySchema = operatorValueOrderBoardQuerySchema.safeExtend({
  businessId: positiveBigintTextSchema.optional(),
  /** `multiple`이면 한 고객의 사업장 둘 이상이 연 공고만이다. */
  opened: z.enum(["all", "multiple"]).default("all"),
  offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
  limit: z.coerce.number().int().min(1).max(maxOperatorValueOrderNotices).default(12),
}).meta({ id: "OperatorValueOrderNoticesQuery" });

/** 받은 순서마다의 건수다. 셋을 더하면 받은 값의 수다. */
export const operatorValueOrderCountsSchema = z.strictObject({
  first: nonNegativeCountSchema,
  second: nonNegativeCountSchema,
  thirdOrLater: nonNegativeCountSchema,
}).meta({ id: "OperatorValueOrderCounts" });

/**
 * 값을 줄 때 저장한 기대 낙찰의 평균이다. 다시 계산하지 않는다. 두 기대가 모두 있는 줄(`comparedCount`)만 평균에 넣고 나머지는 `missingCount`로
 * 센다. `changePercent`는 첫 번째로 받았을 때와 견준 기대 낙찰의 증감(%)을 정수로 반올림한 값이다. 견줄 줄이 없거나 첫 번째 기대가 0이면 null이다.
 */
export const operatorValueOrderExpectationSchema = z.strictObject({
  comparedCount: nonNegativeCountSchema,
  missingCount: nonNegativeCountSchema,
  winRatio: ratioTextSchema.nullable(),
  firstWinRatio: ratioTextSchema.nullable(),
  changePercent: z.number().int().nullable(),
}).meta({ id: "OperatorValueOrderExpectation" });

const customerSchema = z.strictObject({ workspaceId: positiveBigintTextSchema, name: operatorCustomerNameSchema });

/** 상호는 업체가 하나로 이어졌을 때만 있다. 없으면 화면이 사업자번호를 보인다. */
const businessSchema = z.strictObject({
  registeredBusinessId: positiveBigintTextSchema,
  businessNumber: businessNumberTextSchema,
  label: z.string().min(1).nullable(),
});

export const operatorValueOrderBusinessSchema = businessSchema.safeExtend({
  customer: customerSchema,
  /** 이 달 이 사업장이 값을 가장 많이 받은 참가제한지역이다. 지역을 관측한 공고가 없으면 null이다. */
  mainArea: eligibilityAreaSchema.nullable(),
  otherAreaCount: nonNegativeCountSchema,
  noticeCount: z.number().int().min(1),
  orders: operatorValueOrderCountsSchema,
  expectation: operatorValueOrderExpectationSchema,
  /** 값을 받은 공고 가운데 이 사업장이 실제로 낙찰받은 수다. */
  wonCount: nonNegativeCountSchema,
}).meta({ id: "OperatorValueOrderBusiness" });

/**
 * 지역 한 줄이다. 공고의 참가제한지역이 여러 곳이면 그 지역마다 센다. 그래서 지역 줄의 공고를 더하면 전체보다 클 수 있다. `area`가 null인 줄은 지역을
 * 관측하지 못한 공고다.
 */
export const operatorValueOrderAreaSchema = z.strictObject({
  area: eligibilityAreaSchema.nullable(),
  businessCount: z.number().int().min(1),
  noticeCount: z.number().int().min(1),
  assignmentCount: z.number().int().min(1),
  maxBusinessesPerNotice: z.number().int().min(1),
  orders: operatorValueOrderCountsSchema,
  expectation: operatorValueOrderExpectationSchema,
  /** 고객 둘 이상이 연 공고 수다. 여기서만 고객을 가로질러 센다. */
  multipleCustomerAuctionCount: nonNegativeCountSchema,
}).meta({ id: "OperatorValueOrderArea" });

/**
 * 한 달의 배정 집계다. 공고 한 건은 `고객 × 공고`다. `summary`와 `areas`는 지역으로 좁히지 않은 달 전체이고 `businesses`만 `areaId`를 따른다.
 * 정정된 기초금액으로 값을 다시 받은 사업장은 마지막 줄만 센다.
 */
export const operatorValueOrderBoardSchema = z.strictObject({
  asOf: instantTextSchema,
  month: kstMonthTextSchema,
  /** 첫 값이 나간 달이다. 배정이 한 건도 없으면 null이다. */
  firstMonth: kstMonthTextSchema.nullable(),
  /** 이 달 배정을 만든 규칙의 판이다. */
  ruleVersions: z.array(z.string().min(1).max(32)),
  summary: z.strictObject({
    noticeCount: nonNegativeCountSchema,
    multipleBusinessNoticeCount: nonNegativeCountSchema,
    /** 두 번째 이후로 받은 비율이 가장 높은 사업장이다. 두 번째 이후로 받은 곳이 없으면 null이다. */
    mostOftenLater: businessSchema.safeExtend({
      noticeCount: z.number().int().min(1),
      laterCount: z.number().int().min(1),
    }).nullable(),
  }),
  businesses: z.array(operatorValueOrderBusinessSchema),
  areas: z.array(operatorValueOrderAreaSchema),
}).meta({ id: "OperatorValueOrderBoard" });

/**
 * 이 사업장이 실제로 넣은 투찰의 결과다. 배정한 값으로 판정하지 않는다.
 * - `pending`: 개찰 전이거나 명단이 아직 공개되지 않았다.
 * - `not-bid`: 공개된 명단에 이 사업장이 없다.
 * - `other-won`: 넣었고 다른 업체가 낙찰받았다.
 * - `failed`: 유찰이다.
 * - `unknown`: 명단을 읽지 못했거나 결과를 가리지 못했다.
 */
export const operatorValueOrderResultSchema = z.enum(["pending", "not-bid", "won", "below-floor", "other-won", "failed", "unknown"])
  .meta({ id: "OperatorValueOrderResult" });

export const operatorValueOrderAssignmentSchema = businessSchema.safeExtend({
  mainArea: eligibilityAreaSchema.nullable(),
  /** 이 고객이 이 공고에서 몇 번째로 배정한 값인가다(1부터). */
  sequence: z.number().int().min(1),
  firstAssignedAt: instantTextSchema,
  value: auctionLedgerValueSchema,
  /** 기초금액이 정정되기 전에 받은 금액이다. 앞 금액부터다. */
  earlierAmounts: z.array(moneyWireSchema),
  expectedWinRatio: ratioTextSchema.nullable(),
  firstExpectedWinRatio: ratioTextSchema.nullable(),
  changePercent: z.number().int().nullable(),
  /** 두 기대를 센 지난 공고 수다. */
  expectedRoundCount: nonNegativeCountSchema.nullable(),
  result: operatorValueOrderResultSchema,
  /** 명단에 적힌 이 사업장의 투찰 금액과 그 금액의 기초금액 대비 %다. 넣지 않았거나 읽지 못했으면 null이다. */
  bid: auctionLedgerValueSchema.safeExtend({ sameAsAssigned: z.boolean() }).nullable(),
}).meta({ id: "OperatorValueOrderAssignment" });

export const operatorValueOrderNoticeSchema = z.strictObject({
  customer: customerSchema,
  auctionAttemptId: positiveBigintTextSchema,
  organizationLabel: z.string().min(1).nullable(),
  itemLabel: z.string().min(1).nullable(),
  areas: z.array(eligibilityAreaSchema),
  baseAmount: moneyWireSchema,
  firstAssignedAt: instantTextSchema,
  openedAt: instantTextSchema.nullable(),
  /** 두 번째 이후로 받은 값 가운데 기대 낙찰이 가장 크게 줄어든 증감(%)이다. 견줄 값이 없으면 null이다. */
  largestChangePercent: z.number().int().nullable(),
  /** 공고의 결과다. 낙찰한 사업장이 이 공고의 값을 받은 곳이면 그 번호를 함께 낸다. */
  result: z.discriminatedUnion("state", [
    z.strictObject({ state: z.literal("won"), registeredBusinessId: positiveBigintTextSchema }),
    z.strictObject({ state: z.enum(["pending", "other-won", "failed", "unknown"]) }),
  ]),
  /** 명단이 공개된 공고의 실제 하한선이다. */
  floor: auctionLedgerValueSchema.nullable(),
  assignments: z.array(operatorValueOrderAssignmentSchema).min(1),
}).meta({ id: "OperatorValueOrderNotice" });

/** 처음 값이 나간 시각이 최근인 순이다. `total`은 쪽과 무관한 전체 수다. */
export const operatorValueOrderNoticesSchema = z.strictObject({
  asOf: instantTextSchema,
  month: kstMonthTextSchema,
  total: nonNegativeCountSchema,
  notices: z.array(operatorValueOrderNoticeSchema).max(maxOperatorValueOrderNotices),
}).meta({ id: "OperatorValueOrderNotices" });

export type OperatorValueOrderBoardQuery = z.output<typeof operatorValueOrderBoardQuerySchema>;
export type OperatorValueOrderNoticesQuery = z.output<typeof operatorValueOrderNoticesQuerySchema>;
export type OperatorValueOrderCounts = z.infer<typeof operatorValueOrderCountsSchema>;
export type OperatorValueOrderExpectation = z.infer<typeof operatorValueOrderExpectationSchema>;
export type OperatorValueOrderBusiness = z.infer<typeof operatorValueOrderBusinessSchema>;
export type OperatorValueOrderArea = z.infer<typeof operatorValueOrderAreaSchema>;
export type OperatorValueOrderBoardV1Response = z.infer<typeof operatorValueOrderBoardSchema>;
export type OperatorValueOrderResult = z.infer<typeof operatorValueOrderResultSchema>;
export type OperatorValueOrderAssignment = z.infer<typeof operatorValueOrderAssignmentSchema>;
export type OperatorValueOrderNotice = z.infer<typeof operatorValueOrderNoticeSchema>;
export type OperatorValueOrderNoticesV1Response = z.infer<typeof operatorValueOrderNoticesSchema>;

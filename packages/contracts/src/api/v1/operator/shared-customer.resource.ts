/**
 * @module 책임: 같은 공고에 함께 넣은 고객(admin-ia README §5.2, spec §3)의 공개 표현 — 상대 한 줄, 할 일 새 고객 줄의 요약, 고객 화면 사업장
 * 판, 함께 넣은 공고 목록 — 을 소유한다(ADR 0094 결정 5, #707).
 *
 * 지역이 아니라 공고로 잰다. 사업장마다 지난 12개 달(KST, 이번 달 포함)의 공고 집합을 만들고 두 집합이 겹치는 공고 수를 센다. 집합은 투찰이
 * 있으면 그 업체의 투찰 공고, 없으면 넣을 지역에 열린 공고, 둘 다 없으면 셀 수 없다 — 셀 수 없음은 0건과 다른 값이다.
 */
import { z } from "zod";

import { businessNumberTextSchema } from "../../../atoms/business-number";
import { kstDateTextSchema, kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { operatorCustomerNameSchema } from "./customer.resource";

/** 사업장 하나의 판에 싣는 상대 줄 상한이다. 화면은 함께 넣은 수가 많은 순으로 보인다. */
export const maxOperatorSharedCounterparts = 50;
/** 함께 넣은 공고 목록 한 번에 싣는 상한이다. 넘으면 `total`이 전체 수를 말한다. */
export const maxOperatorSharedAttempts = 500;

/**
 * 공고 집합을 무엇으로 만들었나. `bids`는 그 사업장 업체의 투찰 공고(업체 장부와 같은 선택), `areas`는 투찰 기록이 없어 넣을 지역 코드로
 * 열린 공고다. 화면은 한쪽이라도 `areas`면 `넣을 지역 기준`을 붙인다.
 */
export const operatorSharedBasisSchema = z.enum(["bids", "areas"]).meta({ id: "OperatorSharedBasis" });

/** 세는 고객의 상태다. 이용권이 살아 있음 · 마지막 기간이 끝난 지 14일 안(환불 해지 제외) · 새 고객(spec §3). */
export const operatorSharedStandingSchema = z.enum(["active", "ended", "new"]).meta({ id: "OperatorSharedStanding" });

/**
 * 함께 넣은 상대 사업장 한 곳이다. 비율의 분모는 두 집합 크기다 — 이득을 잃는 쪽은 이미 돈을 내는 상대 고객이라 `counterpartAttemptCount`
 * 쪽 비율이 판단의 주 재료다(README §5.2).
 */
const sharedCustomerSchema = z.strictObject({
  workspaceId: positiveBigintTextSchema,
  name: operatorCustomerNameSchema,
  standing: operatorSharedStandingSchema,
});

export const operatorSharedCounterpartSchema = z.strictObject({
  customer: sharedCustomerSchema,
  registeredBusinessId: positiveBigintTextSchema,
  businessNumber: businessNumberTextSchema,
  // eaT 명단에 가장 최근 오른 상호다. 업체가 하나로 이어지지 않았거나 이름이 없으면 null이다.
  label: z.string().min(1).nullable(),
  sharedCount: z.number().int().min(1),
  // 대상 사업장 쪽 공고 집합 크기다.
  ownAttemptCount: z.number().int().min(1),
  counterpartAttemptCount: z.number().int().min(1),
  // 쪽마다 무엇으로 셌는지다. 한 쌍에 표시 하나만 두면 지역으로 센 쪽이 아닌 쪽 수에 `공고`가 붙어 투찰 수를 지역 공고 수로 읽는다.
  ownBasis: operatorSharedBasisSchema,
  counterpartBasis: operatorSharedBasisSchema,
  lastSharedOn: kstDateTextSchema,
}).meta({ id: "OperatorSharedCounterpart" });

/**
 * 할 일 새 고객 줄의 `내용`에 붙는 요약이다(spec §1.2). 그 고객의 어느 사업장도 공고 집합을 만들 수 없으면 `uncountable`이다(`지역 정해야
 * 셀 수 있음`). 셀 수 있으면 가장 많이 겹친 상대 하나와 나머지 수, 집합이 없어 셀 수 없는 상대 사업장 수를 낸다.
 */
export const operatorSharedSummarySchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("uncountable") }),
  z.strictObject({
    state: z.literal("counted"),
    top: operatorSharedCounterpartSchema.nullable(),
    otherCount: nonNegativeCountSchema,
    uncountableCount: nonNegativeCountSchema,
  }),
]).meta({ id: "OperatorSharedSummary" });

/** 세는 고객인데 공고 집합(투찰·넣을 지역)이 없어 셀 수 없는 상대 사업장이다. spec §1.2: 고객 화면 판에는 이름과 함께 보인다. */
export const operatorSharedUncountableSchema = z.strictObject({
  customer: sharedCustomerSchema,
  registeredBusinessId: positiveBigintTextSchema,
  businessNumber: businessNumberTextSchema,
}).meta({ id: "OperatorSharedUncountable" });

/** 고객 화면 사업장 하나의 판이다. `basis`가 null이면 이 사업장은 셀 수 없다. */
export const operatorSharedBusinessSchema = z.strictObject({
  registeredBusinessId: positiveBigintTextSchema,
  basis: operatorSharedBasisSchema.nullable(),
  attemptCount: nonNegativeCountSchema,
  counterparts: z.array(operatorSharedCounterpartSchema).max(maxOperatorSharedCounterparts),
  // 상대 줄 상한과 무관한 수이고, 사업자번호마다 한 곳으로 센다. 한 번호를 고객 여럿이 등록했으면 `counterparts`에 이어서 온다.
  counterpartCount: nonNegativeCountSchema,
  uncountableCounterparts: z.array(operatorSharedUncountableSchema).max(maxOperatorSharedCounterparts),
  uncountableCount: nonNegativeCountSchema,
}).meta({ id: "OperatorSharedBusiness" });

/** 기간은 이번 달을 포함한 KST 12개 달이다. 숫자 옆에 기간을 쓰도록 함께 낸다(AGENTS 7). */
const sharedWindowSchema = z.strictObject({
  fromMonth: kstMonthTextSchema,
  throughMonth: kstMonthTextSchema,
});

/** 고객 한 명의 살아 있는 사업장마다 함께 넣은 고객이다. 사업장 순서는 고객 화면 사업장 줄과 같다(등록 순). */
export const operatorCustomerSharedCustomersSchema = z.strictObject({
  asOf: instantTextSchema,
  window: sharedWindowSchema,
  businesses: z.array(operatorSharedBusinessSchema),
}).meta({ id: "OperatorCustomerSharedCustomers" });

/**
 * 업체 한 곳 화면의 함께 넣은 고객이다(spec §1.4). 업체의 공고 집합은 늘 그 업체의 투찰(`bids`)이고 창 안 투찰이 없으면 0건이다 — 업체는 넣을
 * 지역이 없다. 그 업체의 `우리 고객`은 상대에서 모두 빠진다(그 고객 자신의 사업장이 곧 이 업체다).
 */
export const operatorFirmSharedCustomersSchema = z.strictObject({
  asOf: instantTextSchema,
  window: sharedWindowSchema,
  firm: operatorSharedBusinessSchema.omit({ registeredBusinessId: true, basis: true })
    .safeExtend({ supplierPartyId: positiveBigintTextSchema, basis: z.literal("bids") }),
}).meta({ id: "OperatorFirmSharedCustomers" });

export const operatorSharedAttemptsQuerySchema = z.strictObject({
  with: positiveBigintTextSchema,
}).meta({ id: "OperatorSharedAttemptsQuery" });

export const operatorSharedAttemptSchema = z.strictObject({
  auctionAttemptId: positiveBigintTextSchema,
  openedAt: instantTextSchema,
  organizationLabel: z.string().min(1).nullable(),
  displayBidNo: z.string().min(1).nullable(),
  title: z.string().min(1).nullable(),
}).meta({ id: "OperatorSharedAttempt" });

/**
 * 대상 사업장과 상대 고객(살아 있는 사업장 전부)이 함께 넣은 공고다. 개찰 최근 순이다. 상대가 같은 업체면 세지 않으므로 그 사업장은 빠진다.
 * 대상 쪽 집합을 만들 수 없으면 `basis`가 null이고 공고가 없다.
 */
export const operatorSharedAttemptsSchema = z.strictObject({
  asOf: instantTextSchema,
  window: sharedWindowSchema,
  basis: operatorSharedBasisSchema.nullable(),
  byArea: z.boolean(),
  total: nonNegativeCountSchema,
  attempts: z.array(operatorSharedAttemptSchema).max(maxOperatorSharedAttempts),
}).meta({ id: "OperatorSharedAttempts" });

export type OperatorSharedBasis = z.infer<typeof operatorSharedBasisSchema>;
export type OperatorSharedStanding = z.infer<typeof operatorSharedStandingSchema>;
export type OperatorSharedCounterpart = z.infer<typeof operatorSharedCounterpartSchema>;
export type OperatorSharedSummary = z.infer<typeof operatorSharedSummarySchema>;
export type OperatorSharedBusiness = z.infer<typeof operatorSharedBusinessSchema>;
export type OperatorSharedUncountable = z.infer<typeof operatorSharedUncountableSchema>;
export type OperatorCustomerSharedCustomers = z.infer<typeof operatorCustomerSharedCustomersSchema>;
export type OperatorFirmSharedCustomers = z.infer<typeof operatorFirmSharedCustomersSchema>;
export type OperatorSharedAttempt = z.infer<typeof operatorSharedAttemptSchema>;
export type OperatorSharedAttempts = z.infer<typeof operatorSharedAttemptsSchema>;
export type OperatorSharedAttemptsQuery = z.infer<typeof operatorSharedAttemptsQuerySchema>;

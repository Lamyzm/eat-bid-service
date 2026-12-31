/**
 * @module 책임: 운영자가 고객(계정) 목록을 찾고 고객 한 명을 열어 이름을 붙일 때 주고받는 검색 조건·고객 줄·사업장 줄의 공개 표현을
 * 소유한다(admin-area §5~§7, #384).
 */
import { z } from "zod";

import { businessNumberTextSchema } from "../../../atoms/business-number";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { eligibilityAreaSchema, maxEligibilityAreaSelection } from "../../../values/eligibility-area";
import { accountPassEventKindSchema, accountPassGrantReasonSchema, maxAccountPassMonths } from "./account-pass.resource";
import { businessSlotCountSchema } from "./business-slots.resource";

/** 한 쪽 줄 수다. 서버가 거르고 자르고 센다 — 화면이 전체를 받아 걸러 그리지 않는다(admin-area §12). */
export const operatorCustomerPageSize = 50;
/** 운영자가 붙이는 고객 이름의 길이 상한이다. 표시용이고 식별자가 아니다(AGENTS 2). */
export const maxOperatorCustomerNameLength = 60;
/** 만료 7일 전 칩의 창이다. 화면 말 `만료 7일 전`과 같은 수다. */
export const operatorCustomerEndingWindowDays = 7;

/**
 * 목록 상태 칩이다. 칩이 곧 거르기다(admin-area §7). `no-value`는 이용권이 있는데 값을 못 받는 사업장이 있는 고객이다.
 * 업체를 못 찾은 사업장에도 전국 규칙 값이 나가면서 지금 화면은 그 칩을 쓰지 않는다. 배포 사이의 옛 화면 때문에 남긴다.
 * `over`는 정한 사업장 칸 수보다 많이 등록한 고객이고, 칸 수를 정하지 않은 고객은 들지 않는다(ADR 0146). `unobserved`는 그 번호의 투찰 기록을
 * 찾지 못한 사업장이 있는 고객이고 이용권과 상관없다. `no-area`는 이용 중인데 어느 자리에도 들지 않은 고객이다(ADR 0152).
 * 화면 말은 `전체 · 새 고객 · 이용 중 · 만료 7일 전 · 만료 · 칸 초과 · 지역 없음 · 투찰 기록 못 찾음`이다.
 */
export const operatorCustomerStateFilterSchema = z.enum(["all", "new", "active", "ending", "expired", "no-value", "over", "unobserved", "no-area"])
  .meta({ id: "OperatorCustomerStateFilter" });
/** 최근 변경(이용권 기록) 거르기다. 기본은 전체다 — 칩과 겹쳐 고객을 놓치지 않게 한다. */
export const operatorCustomerChangedFilterSchema = z.enum(["all", "today", "week"]).meta({ id: "OperatorCustomerChangedFilter" });
/** 정렬 넷이다. 화면 말은 `만료일 가까운 순 · 가입 최근 순 · 이름 순 · 고객 번호 순`이다. */
export const operatorCustomerSortSchema = z.enum(["ends", "joined", "name", "number"]).meta({ id: "OperatorCustomerSort" });

/**
 * 검색어는 고객 이름·사업장 상호·사업자번호(앞자리 가능)·로그인 메일·입금자·메모를 한 칸에서 찾는다. 앞뒤 공백은 서버가 걷는다 —
 * 계약에 trim을 두면 portable graph에 transform이 들어간다. 화면은 검색어를 주소에 남기지 않는다(admin-area §4).
 */
export const operatorCustomerListQuerySchema = z.strictObject({
  q: z.string().min(1).max(100).optional(),
  state: operatorCustomerStateFilterSchema.default("all"),
  changed: operatorCustomerChangedFilterSchema.default("all"),
  sort: operatorCustomerSortSchema.default("ends"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  /**
   * `business-slots`면 줄마다 `businessSlots`와 `businesses`, 칩 수에 `over`와 `unobserved`를 더 싣는다. `seat-areas`는 거기에 줄마다 `seatAreas`, 칩 수에
   * `noArea`를 더한다. 보내지 않은 요청의 응답은 그대로다 — 배포 사이의 옛 화면이 모르는 key를 거절한다.
   */
  include: z.enum(["business-slots", "seat-areas"]).optional(),
}).meta({ id: "OperatorCustomerListQuery" });

/**
 * 보이는 고객 이름의 재료다(admin-area §3.1). 운영자 이름 → 대표 사업장 eaT 상호와 나머지 사업장 수 → 이름 없음 차례로 하나다.
 * 상호는 저장하지 않고 읽을 때 만든다(ADR 0032 §7). `이름 없음`과 가입 날짜를 붙이는 글은 화면이 만든다.
 */
export const operatorCustomerNameSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("operator"), text: z.string().min(1).max(maxOperatorCustomerNameLength) }),
  z.strictObject({ kind: z.literal("business"), label: z.string().min(1), otherBusinessCount: nonNegativeCountSchema }),
  z.strictObject({ kind: z.literal("unnamed") }),
]).meta({ id: "OperatorCustomerName" });

/**
 * 계정 이용권의 지금 상태다. `none`은 취소되지 않은 줄이 하나도 없는 계정이고 화면 말은 `이용권 없음`이다. `ending`은 이용 중이면서
 * 마지막 끝이 7일 안이다. `expired`는 줄이 있지만 가장 늦은 끝이 지났다. 발급은 늘 지금부터이고 연장은 앞 줄 끝에 이어 붙으므로
 * 가장 늦은 끝이 미래면 지금을 품는 줄이 있다.
 */
export const operatorCustomerPassStateSchema = z.enum(["none", "active", "ending", "expired"]).meta({ id: "OperatorCustomerPassState" });

/**
 * 목록 한 번 누름 연장의 재료다. 지난번 줄의 기간이 정확히 N달이면 `months`가 있고, 만료일로 준 줄(`직접`)이면 null이다. 화면은
 * 지난번이 `직접`·`시범`·`무료`면 한 번 누름 대신 `연장…`으로 기간·사유를 고르게 한다(admin-area §7).
 */
export const operatorCustomerLastPassSchema = z.strictObject({
  accountPassId: positiveBigintTextSchema,
  months: z.number().int().min(1).max(maxAccountPassMonths).nullable(),
  reason: accountPassGrantReasonSchema,
  payerName: z.string().max(100).nullable(),
}).meta({ id: "OperatorCustomerLastPass" });

/** 가장 최근 이용권 기록 한 줄이다. 오늘 연장한 줄의 `지난 만료일 · 방금 연장`과 `오늘 연장` 띠의 취소 재료다. */
export const operatorCustomerLatestEventSchema = z.strictObject({
  kind: accountPassEventKindSchema,
  accountPassId: positiveBigintTextSchema,
  occurredAt: instantTextSchema,
  previousEndsAt: instantTextSchema.nullable(),
  nextEndsAt: instantTextSchema.nullable(),
  // 그 줄을 지금 무를 수 있으면 기한이다. 가장 나중 줄이고 기한 안일 때만 있다(admin-area §7.1).
  cancelableUntil: instantTextSchema.nullable(),
}).meta({ id: "OperatorCustomerLatestEvent" });

export const operatorCustomerPassSummarySchema = z.strictObject({
  state: operatorCustomerPassStateSchema,
  // 취소되지 않은 줄의 가장 늦은 끝이다(반열림 끝, 만료일은 화면이 끝 − 1일로 읽는다). 줄이 없으면 null이다.
  endsAt: instantTextSchema.nullable(),
  lastPass: operatorCustomerLastPassSchema.nullable(),
  latestEvent: operatorCustomerLatestEventSchema.nullable(),
}).meta({ id: "OperatorCustomerPassSummary" });

/**
 * 사업장 한 줄의 지금 상태다(admin-area §6.4). 한 줄에 하나이고, 앞의 것이 이긴다.
 * - `same-number`: 같은 번호가 다른 고객에도 살아 있다(연결 계정을 정하기 전). 운영자가 정해야 풀리므로 맨 앞이다.
 * - `conflict`: 사업자번호가 eaT 업체 둘 이상을 가리킨다.
 * - `unobserved`: 이 번호가 개찰 명단에 한 번도 안 나왔다.
 * - `no-pass` · `expired`: 계정 이용권이 없거나 끝났다.
 * - `learned` · `formula`: 값이 나간다. 업체로 이어진 사업장은 모두 자기 업체의 학습 값을 받는다(`learned`, #827). `formula`는 계산식 값만
 *   받는 줄이며, 계정마다 값 받는 업체를 하나 고르던 때의 갈래라 지금 판정은 내지 않는다(배포 중 옛 web 호환으로 남긴다).
 */
export const operatorBusinessStatusSchema = z.enum([
  "same-number",
  "conflict",
  "unobserved",
  "no-pass",
  "expired",
  "learned",
  "formula",
]).meta({ id: "OperatorBusinessStatus" });

/** 사업장 하나에 싣는 같은 번호 고객의 상한이다. 서버가 이 수에서 자른다 — 자르지 않으면 번호 하나 때문에 목록 한 쪽이 응답 검증에서 통째로 실패한다. */
export const maxSameNumberCustomers = 50;

/** 같은 번호가 살아 있게 등록된 다른 고객이다. 운영자가 붙인 이름이 없으면 null이고, 화면은 상호로 대신하지 않고 고객 번호로 부른다. */
export const operatorSameNumberCustomerSchema = z.strictObject({
  workspaceId: positiveBigintTextSchema,
  operatorName: z.string().min(1).max(maxOperatorCustomerNameLength).nullable(),
}).meta({ id: "OperatorSameNumberCustomer" });

export const operatorCustomerBusinessSchema = z.strictObject({
  registeredBusinessId: positiveBigintTextSchema,
  // 운영 화면은 고객 사업장을 대조하려고 번호 전체를 받는다. 가림 표기는 화면이 한다.
  businessNumber: businessNumberTextSchema,
  registeredAt: instantTextSchema,
  // eaT 명단에 가장 최근 오른 상호다. 명단에 없으면 null이다.
  label: z.string().min(1).nullable(),
  // 업체가 하나로 대조됐을 때만 있다. `이 업체 값 보기`(`/work?firm=`)의 재료다.
  supplierPartyId: positiveBigintTextSchema.nullable(),
  /**
   * 이 사업장이 자기 업체의 학습 값을 받는가다. 계정이 등록한 사업장은 모두 받으므로(#827) 업체 하나로 대조되면 참이다 — 값 판정과 같은
   * 규칙이다. 이용권 여부와는 따로 계산한다 — 이용권이 없어도 "주면 받는지"를 보인다. 옛 업체별 스위치와 값 받는 업체 지정은 보지 않는다.
   */
  learned: z.boolean(),
  // 같은 번호가 살아 있게 등록된 다른 고객 번호다. 오름차순이다.
  sameNumberWorkspaceIds: z.array(positiveBigintTextSchema).max(maxSameNumberCustomers),
  // `sameNumberWorkspaceIds`와 같은 고객·같은 차례에 이름을 붙인 것이다. `include=same-number-customers`로 물은 요청에만 있다.
  sameNumberCustomers: z.array(operatorSameNumberCustomerSchema).max(maxSameNumberCustomers).optional(),
  monthBidCount: nonNegativeCountSchema,
  status: operatorBusinessStatusSchema,
}).meta({ id: "OperatorCustomerBusiness" });

/**
 * 목록 줄의 사업장이다. 칸마다 누가 들어 있는지(상호·사업자번호)와 살펴볼 것(명단에 없음·같은 번호)만 싣는다. 공고 수와 업체 번호는 고객 한 명
 * 응답에만 있다.
 */
export const operatorCustomerListBusinessSchema = operatorCustomerBusinessSchema.pick({
  registeredBusinessId: true,
  businessNumber: true,
  registeredAt: true,
  label: true,
  status: true,
}).safeExtend({
  sameNumberCustomers: z.array(operatorSameNumberCustomerSchema).max(maxSameNumberCustomers),
}).meta({ id: "OperatorCustomerListBusiness" });

/** 로그인 메일은 운영 응답에만 싣는다. 목록 가림 표기는 화면이 한다(#384). */
export const maxOperatorCustomerMembers = 20;

export const operatorCustomerSummarySchema = z.strictObject({
  workspaceId: positiveBigintTextSchema,
  name: operatorCustomerNameSchema,
  createdAt: instantTextSchema,
  loginEmails: z.array(z.string().min(1).max(320)).max(maxOperatorCustomerMembers),
  // 가장 최근 이용권 줄의 입금자다. 비어 있으면 화면이 `입금자 적기`를 보인다.
  payerName: z.string().max(100).nullable(),
  businessCount: nonNegativeCountSchema,
  // `include`를 보낸 요청에만 있다. null이면 칸 수를 정하지 않은 고객이다. `businessCount`가 더 크면 칸 초과다.
  businessSlots: businessSlotCountSchema.nullable().optional(),
  // `include`를 보낸 요청에만 있다. 등록 차례이고 `businessCount`와 수가 같다.
  businesses: z.array(operatorCustomerListBusinessSchema).optional(),
  // `include=seat-areas`로 물은 요청에만 있다. 지금 든 자리의 지역이고 품목이 여럿이어도 한 번이다. 지역 코드 순이며, 비어 있으면 맡은 지역이 없다.
  seatAreas: z.array(eligibilityAreaSchema).max(maxEligibilityAreaSelection).optional(),
  // 같은 사업자번호가 다른 고객에도 살아 있게 등록된 사업장 수다.
  sameNumberBusinessCount: nonNegativeCountSchema,
  // 이용권이 있는데 값을 못 받는 사업장 수다. 이용권이 없거나 끝난 고객은 0이다 — 그 원인은 이용권 상태가 말한다.
  noValueBusinessCount: nonNegativeCountSchema,
  // 새 고객이다: 사업장을 등록한 적이 있고(뺀 사업장 포함) 이용권 이력(취소되지 않은 기간 줄)이 없으며 운영자가 `새 고객에서 빼기`를 누르지 않았다(admin-area §5).
  isNew: z.boolean(),
  pass: operatorCustomerPassSummarySchema,
  // 이번 달(KST) 개찰한 공고 가운데 이 고객 사업장이 실제로 넣은 공고 수다.
  monthBidCount: nonNegativeCountSchema,
}).meta({ id: "OperatorCustomerSummary" });

/** 칩마다 고객 수다. 검색어와 최근 변경 거르기는 적용하고 상태 칩은 적용하지 않는다 — 칩을 바꿔도 다른 칩의 수가 그대로다. */
export const operatorCustomerStateCountsSchema = z.strictObject({
  all: nonNegativeCountSchema,
  new: nonNegativeCountSchema,
  active: nonNegativeCountSchema,
  ending: nonNegativeCountSchema,
  expired: nonNegativeCountSchema,
  noValue: nonNegativeCountSchema,
}).meta({ id: "OperatorCustomerStateCounts" });

/** 목록 응답의 칩 수다. `over`와 `unobserved`는 `include`를 보낸 요청에만, `noArea`는 `include=seat-areas`에만 있어 늘 있는 칩 수와 자료형을 나눈다. */
export const operatorCustomerListCountsSchema = operatorCustomerStateCountsSchema.safeExtend({
  over: nonNegativeCountSchema.optional(),
  unobserved: nonNegativeCountSchema.optional(),
  noArea: nonNegativeCountSchema.optional(),
}).meta({ id: "OperatorCustomerListCounts" });

export const operatorCustomerMemberSchema = z.strictObject({
  email: z.string().min(1).max(320),
  joinedAt: instantTextSchema,
}).meta({ id: "OperatorCustomerMember" });

/** 고객 이름 바꾸기다. null이면 운영자 이름을 지워 상호 이름으로 돌아간다. 앞뒤 공백은 서버가 걷고, 걷은 뒤 비면 null과 같다. */
export const renameOperatorCustomerCommandSchema = z.strictObject({
  name: z.string().max(maxOperatorCustomerNameLength).nullable(),
}).meta({ id: "RenameOperatorCustomerCommand" });

export type OperatorCustomerListQuery = z.output<typeof operatorCustomerListQuerySchema>;
export type OperatorCustomerStateFilter = z.infer<typeof operatorCustomerStateFilterSchema>;
export type OperatorCustomerChangedFilter = z.infer<typeof operatorCustomerChangedFilterSchema>;
export type OperatorCustomerSort = z.infer<typeof operatorCustomerSortSchema>;
export type OperatorCustomerName = z.infer<typeof operatorCustomerNameSchema>;
export type OperatorCustomerPassState = z.infer<typeof operatorCustomerPassStateSchema>;
export type OperatorCustomerPassSummary = z.infer<typeof operatorCustomerPassSummarySchema>;
export type OperatorCustomerSummary = z.infer<typeof operatorCustomerSummarySchema>;
export type OperatorCustomerStateCounts = z.infer<typeof operatorCustomerStateCountsSchema>;
export type OperatorBusinessStatus = z.infer<typeof operatorBusinessStatusSchema>;
export type OperatorSameNumberCustomer = z.infer<typeof operatorSameNumberCustomerSchema>;
export type OperatorCustomerBusiness = z.infer<typeof operatorCustomerBusinessSchema>;
export type OperatorCustomerListBusiness = z.infer<typeof operatorCustomerListBusinessSchema>;
export type OperatorCustomerMember = z.infer<typeof operatorCustomerMemberSchema>;
export type RenameOperatorCustomerCommand = z.infer<typeof renameOperatorCustomerCommandSchema>;

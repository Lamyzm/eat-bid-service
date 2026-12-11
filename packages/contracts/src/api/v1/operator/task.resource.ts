/**
 * @module 책임: 운영 할 일 `/admin`의 종류·묶음·줄의 공개 표현을 소유한다(ADR 0094 결정 1, admin-ia spec §1.2·§3, #701).
 *
 * 할 일은 저장하지 않고 읽을 때 사실에서 만든다. 그래서 줄에는 "처리했음" 같은 상태가 없고, 줄을 만든 사실(등록 시각·끝·다시 연락할 날)만 싣는다.
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { businessNumberTextSchema } from "../../../atoms/business-number";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { operatorUnsetBusinessSupplierSchema } from "./business-area.resource";
import { operatorCustomerNameSchema } from "./customer.resource";
import { operatorSharedSummarySchema } from "./shared-customer.resource";

/** 종류를 고르지 않았을 때 묶음마다 보이는 줄 수이자, 종류를 고른 목록의 한 쪽 줄 수다(spec §1.2). */
export const operatorTaskPageSize = 50;
/** 업체 줄에 붙이는 `우리 고객`의 상한이다. 화면은 첫 고객과 나머지 수만 쓴다. */
export const maxOperatorTaskFirmCustomers = 20;

/**
 * 할 일 다섯 종류다. 배열 순서가 화면의 묶음 순서다(README §5.1).
 * 새 고객 · 만료 7일 전 · 만료됨 · 지역 정할 사업장 · 다시 연락.
 */
export const operatorTaskKindSchema = z.enum(["new-customer", "expiring", "expired", "unset-area", "follow-up"])
  .meta({ id: "OperatorTaskKind" });

/**
 * 종류를 고르면 그 종류 전체를 쪽으로 나눠 낸다. 고르지 않으면 종류마다 앞 50줄이다.
 * `include=shared`면 새 고객 줄에 함께 넣은 고객 요약을 싣는다(#707). 요청할 때만 싣는다 — 배포 중 옛 화면은 모르는 칸이 오면 응답 전체를 거부한다.
 */
export const operatorTaskListQuerySchema = z.strictObject({
  kind: operatorTaskKindSchema.optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  include: z.literal("shared").optional(),
}).meta({ id: "OperatorTaskListQuery" });

/**
 * 그 대상의 `마지막 연락`이다. 숨기지 않은 `전화`·`문자·카톡` 기록 가운데 가장 최근 줄이다(spec §3). 메모는 연락이 아니라 세지 않는다.
 * 고객과 업체 기록은 합치지 않는다. 없으면 null이고 화면은 `–`를 쓴다.
 */
export const operatorTaskLastContactSchema = z.strictObject({
  writtenAt: instantTextSchema,
  channel: z.enum(["phone", "message"]),
}).meta({ id: "OperatorTaskLastContact" });

export const operatorTaskCustomerSchema = z.strictObject({
  workspaceId: positiveBigintTextSchema,
  name: operatorCustomerNameSchema,
  lastContact: operatorTaskLastContactSchema.nullable(),
}).meta({ id: "OperatorTaskCustomer" });

/** 업체의 `우리 고객` 한 명이다(spec §3 — 세는 고객 가운데 그 업체 사업자번호를 빼지 않은 계정). 새 고객이 먼저, 그다음 번호 순이다. */
export const operatorTaskFirmCustomerSchema = z.strictObject({
  workspaceId: positiveBigintTextSchema,
  name: operatorCustomerNameSchema,
}).meta({ id: "OperatorTaskFirmCustomer" });

export const operatorTaskFirmSchema = z.strictObject({
  supplierPartyId: positiveBigintTextSchema,
  // eaT 명단에 가장 최근 오른 상호다. 명단에 이름이 없으면 null이다.
  label: z.string().min(1).nullable(),
  ourCustomers: z.array(operatorTaskFirmCustomerSchema).max(maxOperatorTaskFirmCustomers),
  ourCustomerCount: nonNegativeCountSchema,
  lastContact: operatorTaskLastContactSchema.nullable(),
}).meta({ id: "OperatorTaskFirm" });

/** 새 고객 줄이다. `registeredAt`은 그 계정이 사업장을 처음 등록한 시각이고 정렬 기준이다(뺀 사업장 포함). */
const newCustomerTaskSchema = z.strictObject({
  kind: z.literal("new-customer"),
  customer: operatorTaskCustomerSchema,
  registeredAt: instantTextSchema,
  // 살아 있는 사업장 가운데 같은 사업자번호가 다른 계정에도 살아 있는 경우, 그 다른 계정 수다.
  sameNumberCustomerCount: nonNegativeCountSchema,
  // `include=shared`를 요청했을 때만 온다.
  shared: operatorSharedSummarySchema.optional(),
});

/** 만료 두 종류의 줄이다. `endsAt`은 마지막 기간 줄의 반열림 끝이고, 만료일은 화면이 끝 − 1일(KST)로 읽는다(고객 목록과 같음). */
const passTaskFields = {
  customer: operatorTaskCustomerSchema,
  endsAt: instantTextSchema,
};
const expiringTaskSchema = z.strictObject({ kind: z.literal("expiring"), ...passTaskFields });
const expiredTaskSchema = z.strictObject({ kind: z.literal("expired"), ...passTaskFields });

/** 지역 정할 사업장 줄이다. 단위가 사업장이라 한 고객이 여러 줄일 수 있다. */
const unsetAreaTaskSchema = z.strictObject({
  kind: z.literal("unset-area"),
  customer: operatorTaskCustomerSchema,
  registeredBusinessId: positiveBigintTextSchema,
  businessNumber: businessNumberTextSchema,
  // eaT 명단에 가장 최근 오른 상호다. 업체가 하나로 이어지지 않았거나 이름이 없으면 null이다.
  businessLabel: z.string().min(1).nullable(),
  // 지역을 모르는 까닭이자 갈 곳이다. 업체가 둘(`conflict`)이면 지역보다 업체를 먼저 정한다(state-words `firm.ambiguous`).
  supplier: operatorUnsetBusinessSupplierSchema,
  registeredAt: instantTextSchema,
});

/** 다시 연락 줄이다. 대상은 고객 또는 업체 하나이고, 업체가 고객 사업장이어도 업체 줄로 따로 뜬다(spec §3). */
const followUpTaskSchema = z.strictObject({
  kind: z.literal("follow-up"),
  target: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("customer"), customer: operatorTaskCustomerSchema }),
    z.strictObject({ kind: z.literal("firm"), firm: operatorTaskFirmSchema }),
  ]),
  nextContactOn: kstDateTextSchema,
});

export const operatorTaskSchema = z.discriminatedUnion("kind", [
  newCustomerTaskSchema,
  expiringTaskSchema,
  expiredTaskSchema,
  unsetAreaTaskSchema,
  followUpTaskSchema,
]).meta({ id: "OperatorTask" });

/** 한 종류의 묶음이다. `count`는 그 종류 전체 수이고 줄 상한과 무관하다. */
export const operatorTaskGroupSchema = z.strictObject({
  kind: operatorTaskKindSchema,
  count: nonNegativeCountSchema,
  items: z.array(operatorTaskSchema).max(operatorTaskPageSize),
}).meta({ id: "OperatorTaskGroup" });

/**
 * 할 일 응답이다. 종류를 고르지 않으면 다섯 묶음이 모두 종류 순서로 온다(0건 묶음도 — 숨기는 것은 화면이다).
 * 종류를 고르면 그 묶음 하나가 `page` 쪽 줄로 온다. `asOf`는 판정 시각이고 `today`는 그 시각의 KST 날이다(지남·오늘 글의 기준).
 */
export const operatorTaskListSchema = z.strictObject({
  asOf: instantTextSchema,
  today: kstDateTextSchema,
  page: z.number().int().min(1),
  pageSize: z.literal(operatorTaskPageSize),
  groups: z.array(operatorTaskGroupSchema).max(5),
}).meta({ id: "OperatorTaskList" });

export type OperatorTaskKind = z.infer<typeof operatorTaskKindSchema>;
export type OperatorTask = z.infer<typeof operatorTaskSchema>;
export type OperatorTaskCustomer = z.infer<typeof operatorTaskCustomerSchema>;
export type OperatorTaskFirm = z.infer<typeof operatorTaskFirmSchema>;
export type OperatorTaskLastContact = z.infer<typeof operatorTaskLastContactSchema>;
export type OperatorTaskListQuery = z.infer<typeof operatorTaskListQuerySchema>;

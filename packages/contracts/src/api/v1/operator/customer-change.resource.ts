/**
 * @module 책임: 운영자가 고객 한 명의 계정 쪽 변경 기록(사업장 등록·빼기, 넣을 지역 변경, 새 고객에서 빼기)과 새 고객 판정의 지금 값을 읽을 때의
 * 공개 표현을 소유한다(ADR 0094 결정 1·4, #689). 이용권 기록은 `account-pass.resource.ts`가 소유하고 화면이 둘을 시각순으로 합친다.
 */
import { z } from "zod";

import { businessNumberTextSchema } from "../../../atoms/business-number";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { maxEligibilityAreaSelection } from "../../../values/eligibility-area";

/** 한 응답이 싣는 기록 수의 상한이다. 최근 순으로 자른다. */
export const maxOperatorCustomerChanges = 200;

/** 사업장을 뺀 사람이다. 그 계정 구성원이면 `customer`, 아니면 `operator`, 처리자를 남기기 전에 뺀 줄은 `unknown`이다. */
export const operatorBusinessRevokerSchema = z.enum(["customer", "operator", "unknown"]).meta({ id: "OperatorBusinessRevoker" });

const businessChangeBase = z.strictObject({
  occurredAt: instantTextSchema,
  registeredBusinessId: positiveBigintTextSchema,
  businessNumber: businessNumberTextSchema,
});

/**
 * 기록 한 줄이다. 넣을 지역은 바뀐 코드만 싣는다 — 참가제한지역 code value 번호이고 이름은 화면이 지역 목록으로 붙인다(AGENTS 2·6).
 * 지역은 운영자만 바꾸므로 처리자 칸이 없다.
 */
export const operatorCustomerChangeSchema = z.discriminatedUnion("kind", [
  businessChangeBase.safeExtend({ kind: z.literal("business-registered") }),
  businessChangeBase.safeExtend({ kind: z.literal("business-revoked"), revoker: operatorBusinessRevokerSchema }),
  businessChangeBase.safeExtend({
    kind: z.literal("area-changed"),
    addedCodeValueIds: z.array(positiveBigintTextSchema).max(maxEligibilityAreaSelection),
    removedCodeValueIds: z.array(positiveBigintTextSchema).max(maxEligibilityAreaSelection),
  }),
  z.strictObject({ kind: z.literal("new-customer-dismissed"), occurredAt: instantTextSchema }),
]).meta({ id: "OperatorCustomerChange" });

/**
 * 새 고객 판정의 지금 값이다. `dismissed`는 `새 고객에서 빼기`를 눌렀고 아직 이용권이 없는 고객이다(화면의 `확인함 · 날짜`).
 * 이용권을 받았거나 사업장을 등록한 적이 없으면 `none`이다.
 */
export const operatorNewCustomerSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("new") }),
  z.strictObject({ state: z.literal("dismissed"), dismissedAt: instantTextSchema }),
  z.strictObject({ state: z.literal("none") }),
]).meta({ id: "OperatorNewCustomer" });

export type OperatorBusinessRevoker = z.infer<typeof operatorBusinessRevokerSchema>;
export type OperatorCustomerChange = z.infer<typeof operatorCustomerChangeSchema>;
export type OperatorNewCustomer = z.infer<typeof operatorNewCustomerSchema>;

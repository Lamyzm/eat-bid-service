/**
 * @module 책임: 업체 한 곳 화면(`/admin/firms/[supplierPartyId]`)의 운영 판 — 업체의 `우리 고객`, `영업 안 함`과 그 이력, 운영자가 적은 전화번호,
 * 업체 점검 사유 — 과 그 쓰기 명령의 공개 표현을 소유한다(ADR 0094 결정 2·3, admin-ia README §5.4·spec §1.4·§3, #712).
 *
 * 업체의 사실은 고객의 사실과 합치지 않는다. 업체가 고객 사업장이 되어도 영업 안 함·전화번호·연락 기록은 업체에 그대로 남는다.
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { phoneNumberTextSchema } from "../../../atoms/phone-number";
import { supplierFirmSchema } from "../../../values/supplier-firm";
import { operatorCustomerNameSchema } from "./customer.resource";
import { operatorFirmPhoneSourceSchema } from "./firm-phone.resource";
import { operatorSharedStandingSchema } from "./shared-customer.resource";

/** 켤 때 적는 사유의 글자 수 상한이다. DB check(`sales_decline_change_reason_when_declined`)와 같은 값이다. */
export const operatorFirmDeclineReasonMaxLength = 200;
/** 판 아래에 보이는 `영업 안 함` 이력 줄 상한이다. 사람이 손으로 켜고 끄는 줄이라 작다. */
export const maxOperatorFirmDeclineChanges = 50;
/** `우리 고객` 줄 상한이다. 같은 사업자번호로 사업장을 등록한 계정 수라 작다. */
export const maxOperatorFirmCustomers = 20;

export const operatorFirmDeclineReasonSchema = z.string().trim().min(1).max(operatorFirmDeclineReasonMaxLength)
  .meta({ id: "OperatorFirmDeclineReason" });

/**
 * 업체의 `우리 고객` 한 명이다(spec §3 — 세는 고객 가운데 그 업체 사업자번호를 빼지 않은 사업장으로 등록한 계정). `endsAt`은 마지막 기간 줄의
 * 반열림 끝이고 화면은 끝 − 1일(KST)을 만료일로 읽는다. 새 고객은 기간이 없어 null이다.
 */
export const operatorFirmCustomerSchema = z.strictObject({
  workspaceId: positiveBigintTextSchema,
  name: operatorCustomerNameSchema,
  standing: operatorSharedStandingSchema,
  endsAt: instantTextSchema.nullable(),
}).meta({ id: "OperatorFirmCustomer" });

/** `영업 안 함`을 켜거나 끈 한 줄이다. 켠 줄에만 사유가 있다. */
export const operatorFirmDeclineChangeSchema = z.discriminatedUnion("declined", [
  z.strictObject({
    declined: z.literal(true),
    reason: operatorFirmDeclineReasonSchema,
    changedAt: instantTextSchema,
    changedByPrincipalId: positiveBigintTextSchema,
  }),
  z.strictObject({
    declined: z.literal(false),
    changedAt: instantTextSchema,
    changedByPrincipalId: positiveBigintTextSchema,
  }),
]).meta({ id: "OperatorFirmDeclineChange" });

/** 전화에 쓰는 번호다. 고른 번호가 없으면 null이다. 출처마다 둔 번호는 `getOperatorFirmPhones`가 읽는다(ADR 0160). */
export const operatorFirmPhoneSchema = z.strictObject({
  phoneNumber: phoneNumberTextSchema,
  updatedAt: instantTextSchema,
}).meta({ id: "OperatorFirmPhone" });

/**
 * 업체 한 곳의 운영 판이다. `decline.changes`는 최근 순이고 첫 줄이 지금 값이다(줄이 없으면 켠 적 없음). `region`은 그 업체가 가장 최근에 넣은
 * 공고의 참가제한지역 이름이다 — 지도 검색 링크의 `상호 · 시군구`에 쓴다. 명단에 오른 적이 없으면 null이다.
 * `valueCheckReason`은 업체 점검 대상에 들어 있을 때 그 사유다(쓰기는 업체 점검 화면).
 */
export const operatorFirmSchema = z.strictObject({
  asOf: instantTextSchema,
  firm: supplierFirmSchema,
  region: z.string().min(1).max(100).nullable(),
  ourCustomers: z.array(operatorFirmCustomerSchema).max(maxOperatorFirmCustomers),
  ourCustomerCount: nonNegativeCountSchema,
  decline: z.strictObject({
    changes: z.array(operatorFirmDeclineChangeSchema).max(maxOperatorFirmDeclineChanges),
  }),
  phone: operatorFirmPhoneSchema.nullable(),
  valueCheckReason: z.string().min(1).max(200).nullable(),
}).meta({ id: "OperatorFirm" });

/** `영업 안 함` 켜기·끄기다. 켤 때 사유가 없으면 400이다. 켜면 같은 거래로 다시 연락할 날을 비운다. */
export const setOperatorFirmDeclineCommandSchema = z.discriminatedUnion("declined", [
  z.strictObject({ declined: z.literal(true), reason: operatorFirmDeclineReasonSchema }),
  z.strictObject({ declined: z.literal(false) }),
]).meta({ id: "SetOperatorFirmDeclineCommand" });

/**
 * 번호를 업체마다 하나만 두던 화면의 저장이다. 번호를 얻은 곳의 칸에 적고 전화에 쓸 번호로 고른다. 이 operation과 `clearOperatorFirmPhone`은
 * 화면이 `saveOperatorFirmPhone` 계열로 옮긴 다음 배포에서 지운다(ADR 0160). 화면은 사람이 적은 표기를 `phoneNumberInputSchema`로 맞춘 뒤 보낸다(고객 전화번호와 같은 계약).
 * 얻은 곳을 보내지 않으면 모른다고 적는다 — 앞 번호의 얻은 곳을 새 번호에 물려주지 않는다. 확인한 날은 저장한 날(KST)로 서버가 적는다.
 */
export const setOperatorFirmPhoneCommandSchema = z.strictObject({
  phoneNumber: phoneNumberTextSchema,
  source: operatorFirmPhoneSourceSchema.optional(),
}).meta({ id: "SetOperatorFirmPhoneCommand" });

/**
 * 화면에 보이던 번호를 적은 시각이다. 번호가 없던 화면은 `none`을 보낸다. 지금 번호와 다르면 바꾸지 않고 지금 판을 돌려주므로, 뒤늦게 저장한 사람이
 * 먼저 저장한 번호를 모르고 덮지 않는다. 본문이 아니라 query에 둔다. 배포가 겹치는 동안의 옛 서버는 이 경로의 query를 읽지 않아 400 없이 예전처럼
 * 저장한다. 번호 자체는 주소에 싣지 않는다.
 */
export const operatorFirmPhoneSeenQuerySchema = z.strictObject({
  seen: z.union([instantTextSchema, z.literal("none")]).optional(),
}).meta({ id: "OperatorFirmPhoneSeenQuery" });

export type OperatorFirmPhoneSeenQuery = z.infer<typeof operatorFirmPhoneSeenQuerySchema>;
export type OperatorFirm = z.infer<typeof operatorFirmSchema>;
export type OperatorFirmCustomer = z.infer<typeof operatorFirmCustomerSchema>;
export type OperatorFirmDeclineChange = z.infer<typeof operatorFirmDeclineChangeSchema>;
export type OperatorFirmPhone = z.infer<typeof operatorFirmPhoneSchema>;
export type SetOperatorFirmDeclineCommand = z.infer<typeof setOperatorFirmDeclineCommandSchema>;
export type SetOperatorFirmPhoneCommand = z.infer<typeof setOperatorFirmPhoneCommandSchema>;

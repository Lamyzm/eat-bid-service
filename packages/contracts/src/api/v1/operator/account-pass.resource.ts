/**
 * @module 책임: 운영자가 계정 이용권을 발급·연장·일괄 연장·취소·해지하고 그 계정의 자리를 고르고 더하고 뺄 때 주고받는 이용권·자리·명령·결과의
 * 공개 표현을 소유한다(ADR 0089 결정 2, ADR 0116 결정 1·2).
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { marketSeatItemSchema } from "./market-seat.resource";

/**
 * 발급·연장 사유다. 기본값이 없어 운영자가 늘 고른다. 해지 사유와 묶음이 달라 같은 `correction`이어도 섞지 않는다(#410).
 * 화면 말은 `입금 · 시범 · 무료 · 정정`이다(상태 사전).
 */
export const accountPassGrantReasonSchema = z.enum(["payment", "pilot", "free", "correction"]).meta({ id: "AccountPassGrantReason" });

/** 해지 사유다. 화면 말은 `환불 · 정정 · 기타`이고 `other`는 메모가 있어야 한다. */
export const accountPassTerminationReasonSchema = z.enum(["refund", "correction", "other"]).meta({ id: "AccountPassTerminationReason" });

export const accountPassEventKindSchema = z.enum(["migrated", "granted", "extended", "canceled", "terminated"])
  .meta({ id: "AccountPassEventKind" });

/** 한 번에 발급·연장할 수 있는 개월 수다. 화면 선택지는 1·3·6·12달이고 넘는 기간은 날짜로 고른다. */
export const maxAccountPassMonths = 12;
const monthsSchema = z.number().int().min(1).max(maxAccountPassMonths);
const memoSchema = z.string().trim().min(1).max(500);
const payerNameSchema = z.string().trim().min(1).max(100);

/**
 * 기간의 끝을 개월 수로 주거나(`1달 · 3달 · 6달 · 12달`) 만료일로 준다(`직접`). 만료일은 KST 달력일이고 그날까지 받는다 — 저장되는 끝은
 * 그다음 날 0시다.
 */
export const accountPassLengthSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("months"), months: monthsSchema }),
  z.strictObject({ kind: z.literal("until"), expiresOn: kstDateTextSchema }),
]).meta({ id: "AccountPassLength" });

export const accountPassSchema = z.strictObject({
  accountPassId: positiveBigintTextSchema,
  // 반열림 `[startsAt, endsAt)`이다. 만료일은 `endsAt` 직전의 KST 날짜다. 해지로 시작 전에 닫힌 줄은 둘이 같다(빈 기간).
  startsAt: instantTextSchema,
  endsAt: instantTextSchema,
  reason: accountPassGrantReasonSchema,
  payerName: z.string().max(100).nullable(),
  memo: z.string().max(500).nullable(),
  createdAt: instantTextSchema,
  // 비어 있으면 운영자가 아니라 이용권 옮기기(ADR 0089 결정 8)가 만든 줄이다.
  createdByPrincipalId: positiveBigintTextSchema.nullable(),
  canceledAt: instantTextSchema.nullable(),
  // 지금 취소할 수 있으면 그 기한이다. 계정의 가장 나중 줄에만 붙는다(admin-area §7.1).
  cancelableUntil: instantTextSchema.nullable(),
}).meta({ id: "AccountPass" });

export const accountPassEventSchema = z.strictObject({
  kind: accountPassEventKindSchema,
  accountPassId: positiveBigintTextSchema,
  occurredAt: instantTextSchema,
  // 비어 있으면 이용권 옮기기가 한 일이다.
  actorPrincipalId: positiveBigintTextSchema.nullable(),
  // 발급·연장·옮김은 발급 사유, 해지는 해지 사유, 취소는 없음이다.
  reason: z.union([accountPassGrantReasonSchema, accountPassTerminationReasonSchema]).nullable(),
  payerName: z.string().max(100).nullable(),
  memo: z.string().max(500).nullable(),
  previousEndsAt: instantTextSchema.nullable(),
  nextEndsAt: instantTextSchema.nullable(),
}).meta({ id: "AccountPassEvent" });

/** 계정 하나의 이용권 판이다. 줄은 시작이 이른 것부터, 기록은 새것부터다. */
export const operatorAccountPassSchema = z.strictObject({
  workspaceId: positiveBigintTextSchema,
  passes: z.array(accountPassSchema).max(200),
  events: z.array(accountPassEventSchema).max(200),
  asOf: instantTextSchema,
}).meta({ id: "OperatorAccountPass" });

/** 한 계정이 한 번에 고르는 자리 수의 상한이다. 80%를 덮는 칸에는 상한이 없지만(PDR-0029 질문 2) 요청 하나의 크기는 묶는다. */
export const maxAccountPassSeats = 200;

/**
 * 운영자가 고르는 자리 하나다. 지역은 eaT 참가제한지역 code value이고 다른 체계의 값이면 거절한다. 품목 칸은 code value가 아니라 의미로 받는다 —
 * 그 의미가 어느 체계의 값인지는 서버가 정한다(AGENTS 6).
 */
export const accountPassSeatTargetSchema = z.strictObject({
  regionCodeValueId: positiveBigintTextSchema,
  item: marketSeatItemSchema,
}).meta({ id: "AccountPassSeatTarget" });

export const grantAccountPassCommandSchema = z.strictObject({
  length: accountPassLengthSchema,
  reason: accountPassGrantReasonSchema,
  payerName: payerNameSchema.optional(),
  memo: memoSchema.optional(),
  // 새 기간에 잡을 자리다. 빠지면 그 계정이 마지막으로 가졌던 자리를 다시 잡고(없으면 자리 없이), 빈 목록이면 자리 없이 준다 — 운영자·시험 계정용이다
  // (PDR-0029 결정 6). 고른 자리 하나라도 찼으면 이용권도 주지 않는다(ADR 0116 결정 2).
  seats: z.array(accountPassSeatTargetSchema).max(maxAccountPassSeats).optional(),
}).meta({ id: "GrantAccountPassCommand" });

/** 연장은 자리를 고르지 않는다. 살아 있는 자리는 새 끝까지 늘고, 끝난 계정이면 마지막으로 가졌던 자리를 다시 잡는다(ADR 0116 결정 1). */
export const extendAccountPassCommandSchema = grantAccountPassCommandSchema.omit({ seats: true }).meta({ id: "ExtendAccountPassCommand" });

/**
 * 여러 계정을 같은 기간·사유로 연장한다. 같은 `requestId`를 다시 보내면 이미 늘린 계정은 건너뛰고 실패한 계정만 다시 한다.
 * 입금자는 계정마다 지난번 줄의 입금자를 잇는다(목록의 한 번 누름 연장과 같은 규칙, admin-area §7).
 */
export const maxBulkAccountPassExtension = 200;
export const bulkExtendAccountPassCommandSchema = z.strictObject({
  requestId: z.uuid(),
  workspaceIds: z.array(positiveBigintTextSchema).min(1).max(maxBulkAccountPassExtension),
  months: monthsSchema,
  reason: accountPassGrantReasonSchema,
  memo: memoSchema.optional(),
}).meta({ id: "BulkExtendAccountPassCommand" });

/** 무를 줄을 운영자가 본 그대로 적는다. 그사이 다른 운영자가 줄을 더했으면 가장 나중 줄이 아니라 거절된다. */
export const cancelAccountPassCommandSchema = z.strictObject({
  accountPassId: positiveBigintTextSchema,
}).meta({ id: "CancelAccountPassCommand" });

/**
 * 해지 시점이다. `now`는 값이 곧바로 멈추고, `months`는 오늘부터 N달 뒤 0시, `on`은 그 만료일 다음 날 0시에 닫는다. 지난 날로 되감지
 * 않는다 — 이미 보인 값의 장부를 바꾸지 않는다(ADR 0089 결정 2).
 */
export const accountPassTerminationPointSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("now") }),
  z.strictObject({ kind: z.literal("months"), months: monthsSchema }),
  z.strictObject({ kind: z.literal("on"), expiresOn: kstDateTextSchema }),
]).meta({ id: "AccountPassTerminationPoint" });

export const terminateAccountPassCommandSchema = z.strictObject({
  // 운영자가 확인 창에 적은 고객 번호다. 경로의 계정과 다르면 거절한다 — 다른 고객 화면에서 잘못 누른 해지를 서버에서도 막는다.
  confirmWorkspaceId: positiveBigintTextSchema,
  point: accountPassTerminationPointSchema,
  reason: accountPassTerminationReasonSchema,
  memo: memoSchema.optional(),
}).meta({ id: "TerminateAccountPassCommand" });

/** 겹치는 자리의 주인이다. 이름은 운영자 이름, 없으면 대표 사업장의 eaT 상호다. 둘 다 없으면 비어 있다(admin-area §3.1). */
export const accountPassSeatHolderSchema = z.strictObject({
  workspaceId: positiveBigintTextSchema,
  name: z.string().max(200).nullable(),
}).meta({ id: "AccountPassSeatHolder" });

/** 고른 자리를 그 기간에 이미 가진 줄이다. 주인이 같은 계정일 수도 있다 — 겹침 금지 제약은 계정을 가리지 않는다. */
export const accountPassSeatConflictSchema = z.strictObject({
  seat: accountPassSeatTargetSchema,
  // 그 지역 code의 가장 새 관측 이름이다. 아직 관측되지 않았으면 비어 있다.
  regionLabel: z.string().max(200).nullable(),
  holder: accountPassSeatHolderSchema,
  holderEndsAt: instantTextSchema,
}).meta({ id: "AccountPassSeatConflict" });

/**
 * 저장하지 못한 이유다. 409 대신 성공 응답 안의 결과로 돌려주는 이유는 공개 Problem code가 상태마다 하나라 운영자에게 무엇이 막았는지
 * 말할 수 없기 때문이다(시장 자리와 같다).
 */
export const accountPassRejectionSchema = z.discriminatedUnion("reason", [
  // 이미 이용 중인 계정에 새로 발급하려 했다. 연장을 쓴다.
  z.strictObject({ reason: z.literal("pass-active"), endsAt: instantTextSchema }),
  // 고른 만료일이 시작보다 앞이다.
  z.strictObject({ reason: z.literal("expiry-before-start") }),
  // 일괄 연장에서 그사이 끝난 계정이다. 다시 줄 때는 고객 화면에서 오늘부터 발급한다.
  z.strictObject({ reason: z.literal("pass-ended") }),
  // 취소할 줄이 없거나, 가장 나중 줄이 아니거나, 기한이 지났거나, 옮겨 온 줄이거나, 뒤에 해지가 있었다.
  z.strictObject({ reason: z.literal("not-latest") }),
  z.strictObject({ reason: z.literal("cancel-deadline-passed"), deadline: instantTextSchema }),
  z.strictObject({ reason: z.literal("not-cancelable") }),
  // 해지할 이용 중인 기간이 없다.
  z.strictObject({ reason: z.literal("no-active-pass") }),
  z.strictObject({ reason: z.literal("confirmation-mismatch") }),
  // 해지 시점이 오늘보다 앞이거나 이용권의 마지막 끝 뒤다.
  z.strictObject({ reason: z.literal("termination-in-past") }),
  z.strictObject({ reason: z.literal("termination-after-pass-end"), endsAt: instantTextSchema }),
  z.strictObject({ reason: z.literal("memo-required") }),
  // 고른 자리(또는 연장으로 늘릴 자리)를 그 기간에 다른 줄이 가졌다. 걸린 자리 전부를 싣고, 이용권 줄도 쓰지 않았다(ADR 0116 결정 2).
  z.strictObject({ reason: z.literal("seat-taken"), conflicts: z.array(accountPassSeatConflictSchema).min(1).max(maxAccountPassSeats) }),
  // 자리 더하기에서 이 계정이 이미 가진 자리다. 아무것도 쓰지 않았다.
  z.strictObject({ reason: z.literal("seat-already-held") }),
  // 자리 빼기에서 이미 끝났거나 이 계정의 자리가 아니다.
  z.strictObject({ reason: z.literal("seat-ended") }),
  z.strictObject({ reason: z.literal("region-not-eligibility-area"), regionCodeValueId: positiveBigintTextSchema }),
  // 그 품목 칸이 아직 원천에 관측되지 않았다.
  z.strictObject({ reason: z.literal("item-not-observed"), item: marketSeatItemSchema }),
]).meta({ id: "AccountPassRejection" });

export const accountPassCommandResultSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("saved"), accountPass: operatorAccountPassSchema }),
  z.strictObject({ kind: z.literal("rejected"), rejection: accountPassRejectionSchema }),
]).meta({ id: "AccountPassCommandResult" });

/** 일괄 연장의 계정 한 줄 결과다. `already-extended`는 같은 요청 id로 이미 늘린 계정이다. */
export const bulkAccountPassExtensionItemSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("extended"), workspaceId: positiveBigintTextSchema, previousEndsAt: instantTextSchema, endsAt: instantTextSchema }),
  z.strictObject({ kind: z.literal("already-extended"), workspaceId: positiveBigintTextSchema, endsAt: instantTextSchema }),
  z.strictObject({ kind: z.literal("rejected"), workspaceId: positiveBigintTextSchema, rejection: accountPassRejectionSchema }),
  z.strictObject({ kind: z.literal("not-found"), workspaceId: positiveBigintTextSchema }),
]).meta({ id: "BulkAccountPassExtensionItem" });

export const bulkAccountPassExtensionResultSchema = z.strictObject({
  requestId: z.uuid(),
  items: z.array(bulkAccountPassExtensionItemSchema).max(maxBulkAccountPassExtension),
}).meta({ id: "BulkAccountPassExtensionResult" });

/** 계정의 자리 줄 하나다. 반열림 `[startsAt, endsAt)`이고, 빼기·해지·취소로 잘린 줄과 빈 기간(시작 = 끝)도 그대로 싣는다. */
export const accountPassSeatSchema = z.strictObject({
  marketSeatId: positiveBigintTextSchema,
  regionCodeValueId: positiveBigintTextSchema,
  regionCode: z.string().min(1).max(32),
  // 그 지역 code의 가장 새 관측 이름이다. 아직 관측되지 않았으면 비어 있다.
  regionLabel: z.string().max(200).nullable(),
  item: marketSeatItemSchema,
  startsAt: instantTextSchema,
  endsAt: instantTextSchema,
}).meta({ id: "AccountPassSeat" });

/** 계정 하나의 자리 판이다. 줄은 시작이 이른 것부터다. 이용권 판과 따로 둔 이유는 이미 배포된 이용권 응답에 key를 더하지 않기 위해서다. */
export const operatorAccountPassSeatsSchema = z.strictObject({
  workspaceId: positiveBigintTextSchema,
  seats: z.array(accountPassSeatSchema).max(1000),
  asOf: instantTextSchema,
}).meta({ id: "OperatorAccountPassSeats" });

/** 쓰는 도중 자리 하나를 지금부터 그 계정 이용권의 마지막 끝까지 더한다. */
export const addAccountPassSeatCommandSchema = z.strictObject({
  seat: accountPassSeatTargetSchema,
  memo: memoSchema.optional(),
}).meta({ id: "AddAccountPassSeatCommand" });

/** 자리 빼기의 사유다. 화면 말은 `고객 요청 · 정정 · 해지`다(seat-map §4.2). */
export const accountPassSeatRemovalReasonSchema = z.enum(["customer-request", "seat-correction", "seat-termination"])
  .meta({ id: "AccountPassSeatRemovalReason" });

/** 살아 있는 자리 줄 하나의 끝을 지금으로 자른다. 이용권 줄은 그대로다. */
export const removeAccountPassSeatCommandSchema = z.strictObject({
  reason: accountPassSeatRemovalReasonSchema,
  memo: memoSchema.optional(),
}).meta({ id: "RemoveAccountPassSeatCommand" });

export const accountPassSeatCommandResultSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("saved"), seats: operatorAccountPassSeatsSchema }),
  z.strictObject({ kind: z.literal("rejected"), rejection: accountPassRejectionSchema }),
]).meta({ id: "AccountPassSeatCommandResult" });

export type AccountPassGrantReason = z.infer<typeof accountPassGrantReasonSchema>;
export type AccountPassTerminationReason = z.infer<typeof accountPassTerminationReasonSchema>;
export type AccountPassLength = z.infer<typeof accountPassLengthSchema>;
export type AccountPassTerminationPoint = z.infer<typeof accountPassTerminationPointSchema>;
export type OperatorAccountPass = z.infer<typeof operatorAccountPassSchema>;
export type GrantAccountPassCommand = z.infer<typeof grantAccountPassCommandSchema>;
export type ExtendAccountPassCommand = z.infer<typeof extendAccountPassCommandSchema>;
export type BulkExtendAccountPassCommand = z.infer<typeof bulkExtendAccountPassCommandSchema>;
export type CancelAccountPassCommand = z.infer<typeof cancelAccountPassCommandSchema>;
export type TerminateAccountPassCommand = z.infer<typeof terminateAccountPassCommandSchema>;
export type AccountPassRejection = z.infer<typeof accountPassRejectionSchema>;
export type AccountPassCommandResult = z.infer<typeof accountPassCommandResultSchema>;
export type BulkAccountPassExtensionResult = z.infer<typeof bulkAccountPassExtensionResultSchema>;
export type AccountPassSeatTarget = z.infer<typeof accountPassSeatTargetSchema>;
export type OperatorAccountPassSeats = z.infer<typeof operatorAccountPassSeatsSchema>;
export type AddAccountPassSeatCommand = z.infer<typeof addAccountPassSeatCommandSchema>;
export type RemoveAccountPassSeatCommand = z.infer<typeof removeAccountPassSeatCommandSchema>;
export type AccountPassSeatCommandResult = z.infer<typeof accountPassSeatCommandResultSchema>;

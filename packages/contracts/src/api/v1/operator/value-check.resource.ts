/**
 * @module 책임: 운영자가 확인 대상 업체를 넣고 빼고 그 계산 상태를 읽을 때 주고받는 확인 대상·명령·결과의 공개 표현을 소유한다(ADR 0090 결정 8).
 */
import { z } from "zod";

import { businessNumberTextSchema } from "../../../atoms/business-number";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { supplierFirmSchema } from "../../../values/supplier-firm";

/** 까닭 글의 상한이다. DB check(`app.value_check_target`)와 같은 값이다. */
export const valueCheckReasonMaxLength = 200;

/**
 * 재생 성적의 계산 상태다. 상태는 확인 대상 줄이 아니라 mart의 build 원장에서 파생한다 — dataplane은 `app`에 쓰지 않는다.
 * `pending`은 5분 예약이 아직 집지 않은 줄, `computing`은 계산 중인 build가 있는 줄, `done`은 활성 성적에 그 업체 줄이 있는 줄,
 * `failed`는 마지막 계산이 실패한 줄이다. DB 일시 오류로 실패한 줄은 몇 회차 안에 저절로 다시 계산되고, 그 밖의 실패는
 * 운영자가 빼고 다시 넣으면 새 줄로 다시 계산한다.
 */
export const valueCheckStatusSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("pending") }),
  z.strictObject({ kind: z.literal("computing"), startedAt: instantTextSchema }),
  z.strictObject({
    kind: z.literal("done"),
    // 계산을 시작한 시각과 성적이 공개된 시각이다. 넣은 시각부터 끝까지가 운영자가 기다린 시간이다.
    startedAt: instantTextSchema,
    finishedAt: instantTextSchema,
  }),
  z.strictObject({
    kind: z.literal("failed"),
    startedAt: instantTextSchema,
    // dataplane 실패 분류(`CONFIGURATION` 등)다. 원문 오류는 Argo 기록에 있다.
    failureCategory: z.string().min(1).max(64),
  }),
]).meta({ id: "ValueCheckStatus" });

export const valueCheckTargetSchema = z.strictObject({
  valueCheckTargetId: positiveBigintTextSchema,
  firm: supplierFirmSchema,
  reason: z.string().min(1).max(valueCheckReasonMaxLength),
  addedAt: instantTextSchema,
  addedByPrincipalId: positiveBigintTextSchema,
  status: valueCheckStatusSchema,
}).meta({ id: "ValueCheckTarget" });

/** 행위자는 세션에서 온다. 업체는 번호로 받고 서버가 등록 사업자와 같은 대조 규칙으로 업체 하나를 찾는다. */
export const addValueCheckTargetCommandSchema = z.strictObject({
  businessNumber: businessNumberTextSchema,
  // 앞뒤 공백은 서버가 걷어 낸 뒤 DB check(공백 아닌 글 1~200자)에 맞춘다. schema에 trim을 두면 portable 계약에 overwrite가 들어간다.
  reason: z.string().min(1).max(valueCheckReasonMaxLength),
  // 재생할 끝난 달 수다(#1041). 보내지 않으면 지난 1년이다 — 옛 web은 이 칸을 모른다. 더 긴 기간은 영업 상담에서 운영자가 고른다.
  periodMonths: z.union([z.literal(12), z.literal(24), z.literal(36)]).optional(),
}).meta({ id: "AddValueCheckTargetCommand" });

/**
 * 넣거나 빼지 못한 이유다. 409 대신 성공 응답 안의 결과로 돌려준다 — 공개 Problem code가 상태마다 하나라 "이미 어느 줄로 확인 중인지"를
 * 말할 수 없다(학습 맞춤 스위치와 같은 이유).
 */
export const valueCheckRejectionSchema = z.discriminatedUnion("reason", [
  // eaT 명단에서 이 번호를 아직 본 적이 없다. 투찰 기록이 없으면 재생할 공고도 없다.
  z.strictObject({ reason: z.literal("business-not-observed") }),
  // 한 번호가 업체 둘을 가리킨다. 어느 쪽인지 원본이 말해 주지 않으므로 고르지 않는다(ADR 0032 §7).
  z.strictObject({ reason: z.literal("business-evidence-conflict") }),
  // 같은 업체가 이미 확인 중이다.
  z.strictObject({ reason: z.literal("already-checking"), valueCheckTargetId: positiveBigintTextSchema }),
  // 뺄 줄이 없거나 이미 뺐다.
  z.strictObject({ reason: z.literal("not-checking") }),
]).meta({ id: "ValueCheckRejection" });

export const valueCheckCommandResultSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("added"), target: valueCheckTargetSchema }),
  z.strictObject({ kind: z.literal("removed"), removedAt: instantTextSchema }),
  z.strictObject({ kind: z.literal("rejected"), rejection: valueCheckRejectionSchema }),
]).meta({ id: "ValueCheckCommandResult" });

export type ValueCheckStatus = z.infer<typeof valueCheckStatusSchema>;
export type ValueCheckTarget = z.infer<typeof valueCheckTargetSchema>;
export type AddValueCheckTargetCommand = z.infer<typeof addValueCheckTargetCommandSchema>;
export type ValueCheckRejection = z.infer<typeof valueCheckRejectionSchema>;
export type ValueCheckCommandResult = z.infer<typeof valueCheckCommandResultSchema>;

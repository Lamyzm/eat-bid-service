/**
 * @module 책임: 운영자가 업체와 통화하려고 담은 목록, 맡은 사람, 통화와 결과의 공개 표현과 쓰기 명령을 소유한다(ADR 0158).
 *
 * 모두 운영자 화면에만 쓴다. 다른 사람 때문에 되지 않은 것(통화 중, 맡음, 목록이 바뀜)은 오류가 아니라 결과의 한 갈래다. 서버가 Problem의 세부
 * 코드를 상태 이름으로 바꾸므로, 오류로 돌려주면 화면이 까닭을 가를 수 없다.
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { phoneNumberTextSchema } from "../../../atoms/phone-number";
import { moneyWireSchema } from "../../../values/money";
import { supplierFirmSchema } from "../../../values/supplier-firm";
import { operatorCustomerNameSchema } from "./customer.resource";
import { operatorListedFirmSchema } from "./firm-list.resource";
import { operatorFirmPhoneSourceSchema } from "./firm-phone.resource";
import { operatorNoteBodySchema } from "./operator-note.resource";

/** 담을 수 있는 업체 수다. 사람이 차례로 전화하는 목록이라 작다. 넘으면 담지 않고 그렇게 답한다. */
export const maxOperatorCallListFirms = 300;
/** 연락한 적이 있는 업체 수의 상한이다. 전국 업체 수를 넘지 못한다. */
export const maxOperatorContactedFirms = 30_000;
/** 업체 하나의 통화 목록이 싣는 상한이다. 최근 순으로 자른다. */
export const maxOperatorFirmCalls = 200;
/** 업체 한 줄에 함께 싣는, 같은 지역과 품목의 고객과 이미 기록을 받은 업체의 상한이다. 넘으면 앞의 것만 싣는다. */
export const maxOperatorCallSeatEntries = 100;

/**
 * 통화 결과다. `record-sent` 기록을 보냄, `later` 나중에 다시, `not-interested` 관심 없음, `no-answer` 안 받음, `wrong-number` 번호 틀림,
 * `refused` 전화를 거절함. `record-sent`, `not-interested`, `refused`는 목록에서 빠지고 맡은 사람도 풀린다.
 */
export const operatorCallResultSchema = z
  .enum(["record-sent", "later", "not-interested", "no-answer", "wrong-number", "refused"])
  .meta({ id: "OperatorCallResult" });

/** 통화에서 들은 어려워하는 점이다. 넣을 값 정하기, 드는 시간, 적은 낙찰, 하한미달, 결과 확인이다. */
export const operatorCallDifficultySchema = z
  .enum(["choosing-value", "time", "few-awards", "below-floor", "checking-results"])
  .meta({ id: "OperatorCallDifficulty" });

/** 운영자 한 명이다. 이름은 로그인한 계정의 이름이고, 계정에 이름이 없으면 null이다. */
export const operatorCallerSchema = z.strictObject({
  principalId: positiveBigintTextSchema,
  name: z.string().min(1).max(200).nullable(),
}).meta({ id: "OperatorCaller" });

/** 업체의 마지막 연락이다. 결과를 남긴 통화와, 숨기지 않은 전화·문자 기록 가운데 가장 늦은 것이다. */
export const operatorFirmLastContactSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("call"),
    result: operatorCallResultSchema,
    at: instantTextSchema,
    principalId: positiveBigintTextSchema,
  }),
  z.strictObject({
    kind: z.literal("note"),
    channel: z.enum(["phone", "message"]),
    at: instantTextSchema,
    principalId: positiveBigintTextSchema,
  }),
]).meta({ id: "OperatorFirmLastContact" });

/**
 * 통화할 업체 한 곳이다. 목록과 통화 재료가 같은 모양을 쓴다.
 *
 * - `listed`: 업체 목록의 그 업체 줄이다. 기간 안에 넣은 공고가 없거나 아직 센 build가 없으면 null이다.
 * - `holder`: 지금 맡은 사람과 마지막으로 맡는 날(KST, 그날까지 포함)이다. 기한이 지났으면 null이다.
 * - `openCall`: 지금 통화 중인 사람이다. 창을 닫고 나가 오래 열린 채 남은 통화는 싣지 않는다.
 * - `seatCustomers`: 이 업체가 주로 넣는 지역과 품목에 이미 든 고객이다.
 * - `seatRecordFirms`: 같은 지역과 품목에서 이미 기록을 받은 다른 업체다. 가장 최근에 받은 순이다.
 */
export const operatorCallFirmSchema = supplierFirmSchema.pick({ supplierPartyId: true, supplierLabel: true }).safeExtend({
  listed: operatorListedFirmSchema.nullable(),
  declined: z.boolean(),
  phone: z.strictObject({
    phoneNumber: phoneNumberTextSchema,
    // 얻은 곳을 함께 적기 전의 번호는 null이다.
    source: operatorFirmPhoneSourceSchema.nullable(),
    // 번호가 맞는 것을 마지막으로 확인한 날이다. 확인한 날을 함께 적기 전의 번호는 null이다.
    confirmedOn: kstDateTextSchema.nullable(),
    updatedAt: instantTextSchema,
  }).nullable(),
  nextContactOn: kstDateTextSchema.nullable(),
  lastContact: operatorFirmLastContactSchema.nullable(),
  holder: z.strictObject({ principalId: positiveBigintTextSchema, throughOn: kstDateTextSchema }).nullable(),
  openCall: z.strictObject({
    callId: positiveBigintTextSchema,
    principalId: positiveBigintTextSchema,
    startedAt: instantTextSchema,
  }).nullable(),
  seatCustomers: z.array(z.strictObject({
    workspaceId: positiveBigintTextSchema,
    name: operatorCustomerNameSchema,
  })).max(maxOperatorCallSeatEntries),
  seatRecordFirms: z.array(supplierFirmSchema.pick({ supplierPartyId: true, supplierLabel: true }).safeExtend({
    sentOn: kstDateTextSchema,
  })).max(maxOperatorCallSeatEntries),
}).meta({ id: "OperatorCallFirm" });

/**
 * 연락한 적이 있거나 다시 연락할 날이 잡힌 업체다. 업체 목록을 연락한 업체로 좁히거나 연락한 순으로 세울 때 쓴다.
 *
 * `lastContactedOn`은 마지막으로 연락한 날(KST)이고, 연락한 적이 없으면 null이다. `include=last-contacted-on`으로 물은 요청에만 싣는다. 배포가
 * 겹치는 동안의 옛 화면은 이 key를 모르는 strict schema로 읽는다.
 */
export const operatorContactedFirmSchema = z.strictObject({
  supplierPartyId: positiveBigintTextSchema,
  contacted: z.boolean(),
  lastContactedOn: kstDateTextSchema.nullable().optional(),
  nextContactOn: kstDateTextSchema.nullable(),
}).meta({ id: "OperatorContactedFirm" });

/**
 * 끝난 통화 한 번이다. `result`가 null이면 결과를 남기지 않고 나간 통화다. 메모 글은 연락 기록 판의 줄이 소유하므로 번호만 싣는다.
 */
export const operatorFirmCallSchema = z.strictObject({
  callId: positiveBigintTextSchema,
  principalId: positiveBigintTextSchema,
  startedAt: instantTextSchema,
  endedAt: instantTextSchema,
  result: operatorCallResultSchema.nullable(),
  difficulties: z.array(operatorCallDifficultySchema).max(operatorCallDifficultySchema.options.length),
  noteId: positiveBigintTextSchema.nullable(),
}).meta({ id: "OperatorFirmCall" });

/**
 * 낙찰 업체 바로 다음으로 낮은 값을 넣은 공고 가운데 낙찰값과 가장 가까웠던 하나다. 가까움은 기초금액 대비 비율로 견준다. 낙찰 업체와 같은 금액을 넣은
 * 공고는 들지 않으므로 `gapAmount`는 0보다 크다.
 */
export const operatorClosestNextRankSchema = z.strictObject({
  auctionAttemptId: positiveBigintTextSchema,
  openedOn: kstDateTextSchema,
  organizationLabel: z.string().min(1).max(200).nullable(),
  gapAmount: moneyWireSchema,
}).meta({ id: "OperatorClosestNextRank" });

/** 목록에서의 자리다. 목록에 없으면 이 값 자체가 null이다. */
export const operatorCallListPlaceSchema = z.strictObject({
  at: z.number().int().min(1).max(maxOperatorCallListFirms),
  of: z.number().int().min(1).max(maxOperatorCallListFirms),
}).meta({ id: "OperatorCallListPlace" });

/** 이미 고객이 있는 지역과 품목인 것을 보고도 담거나 전화하는지다. false로 보내면 고객이 있을 때 담지 않고 그 고객을 돌려준다. */
export const operatorSeatConfirmationSchema = z.strictObject({ seatConfirmed: z.boolean() })
  .meta({ id: "OperatorSeatConfirmation" });

const seatTaken = z.strictObject({
  kind: z.literal("seat-taken"),
  customers: operatorCallFirmSchema.shape.seatCustomers.min(1),
});
const declined = z.strictObject({ kind: z.literal("declined") });
const onCall = z.strictObject({ kind: z.literal("on-call"), principalId: positiveBigintTextSchema });

export const operatorCallListAddOutcomeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("added") }),
  seatTaken,
  declined,
  z.strictObject({ kind: z.literal("full") }),
]).meta({ id: "OperatorCallListAddOutcome" });

export const operatorCallListRemoveOutcomeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("removed") }),
  onCall,
]).meta({ id: "OperatorCallListRemoveOutcome" });

/** 목록에 있는 업체 모두를 새 차례로 보낸다. */
export const operatorCallListOrderCommandSchema = z.strictObject({
  supplierPartyIds: z.array(positiveBigintTextSchema).min(1).max(maxOperatorCallListFirms),
}).meta({ id: "SetOperatorCallListOrderCommand" });

/** `list-changed`는 그사이 누가 담거나 뺀 것이다. 차례를 저장하지 않았으므로 화면이 목록을 다시 읽는다. */
export const operatorCallListOrderOutcomeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("saved") }),
  z.strictObject({ kind: z.literal("list-changed") }),
]).meta({ id: "OperatorCallListOrderOutcome" });

export const operatorFirmHoldOutcomeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("held") }),
  onCall,
  declined,
]).meta({ id: "OperatorFirmHoldOutcome" });

/** `held-by-other`는 다른 운영자가 맡은 업체다. 넘겨받은 뒤에 시작한다. */
export const operatorCallStartOutcomeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("started"), callId: positiveBigintTextSchema }),
  seatTaken,
  declined,
  onCall,
  z.strictObject({ kind: z.literal("held-by-other"), principalId: positiveBigintTextSchema, throughOn: kstDateTextSchema }),
  z.strictObject({ kind: z.literal("no-phone") }),
  z.strictObject({ kind: z.literal("full") }),
]).meta({ id: "OperatorCallStartOutcome" });

const resultDetails = z.strictObject({
  difficulties: z.array(operatorCallDifficultySchema).max(operatorCallDifficultySchema.options.length),
  memo: operatorNoteBodySchema.nullable(),
});

/**
 * 통화 결과다. 거절한 업체에는 다시 연락할 날을 잡을 수 없어 그 갈래에는 칸이 없다. 나머지는 날을 잡거나(`YYYY-MM-DD`, 내일부터) 비운다(null).
 * 지난 약속을 모르고 넘기지 않게 `그대로 둠`을 받지 않는다.
 */
export const recordOperatorCallResultCommandSchema = z.discriminatedUnion("result", [
  resultDetails.safeExtend({
    result: operatorCallResultSchema.exclude(["refused"]),
    nextContactOn: kstDateTextSchema.nullable(),
  }),
  resultDetails.safeExtend({ result: z.literal("refused") }),
]).meta({ id: "RecordOperatorCallResultCommand" });

/**
 * `already-recorded`는 이미 결과를 남긴 통화다. 새로 쓰지 않고 남아 있는 결과를 싣는다. `declined`는 통화하는 사이 전화하지 않을 업체로 표시돼 다시
 * 연락할 날을 잡을 수 없는 것이다. 아무것도 저장하지 않았으므로 날을 비우고 다시 보낸다.
 */
export const operatorCallRecordOutcomeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("recorded") }),
  z.strictObject({ kind: z.literal("already-recorded"), result: operatorCallResultSchema }),
  declined,
]).meta({ id: "OperatorCallRecordOutcome" });

export type OperatorCallResult = z.infer<typeof operatorCallResultSchema>;
export type OperatorCallDifficulty = z.infer<typeof operatorCallDifficultySchema>;
export type OperatorCaller = z.infer<typeof operatorCallerSchema>;
export type OperatorCallFirm = z.infer<typeof operatorCallFirmSchema>;
export type OperatorContactedFirm = z.infer<typeof operatorContactedFirmSchema>;
export type OperatorFirmCall = z.infer<typeof operatorFirmCallSchema>;
export type OperatorClosestNextRank = z.infer<typeof operatorClosestNextRankSchema>;
export type OperatorSeatConfirmation = z.infer<typeof operatorSeatConfirmationSchema>;
export type OperatorCallListAddOutcome = z.infer<typeof operatorCallListAddOutcomeSchema>;
export type OperatorCallListRemoveOutcome = z.infer<typeof operatorCallListRemoveOutcomeSchema>;
export type OperatorCallListOrderCommand = z.infer<typeof operatorCallListOrderCommandSchema>;
export type OperatorCallListOrderOutcome = z.infer<typeof operatorCallListOrderOutcomeSchema>;
export type OperatorFirmHoldOutcome = z.infer<typeof operatorFirmHoldOutcomeSchema>;
export type OperatorCallStartOutcome = z.infer<typeof operatorCallStartOutcomeSchema>;
export type RecordOperatorCallResultCommand = z.infer<typeof recordOperatorCallResultCommandSchema>;
export type OperatorCallRecordOutcome = z.infer<typeof operatorCallRecordOutcomeSchema>;

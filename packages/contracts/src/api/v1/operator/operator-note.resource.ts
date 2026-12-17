/**
 * @module 책임: 운영자가 고객 또는 업체 하나에 남기는 연락 기록과 다시 연락할 날의 공개 표현(줄·지금 날·남기기 명령)을 소유한다
 * (ADR 0094 결정 2·3, admin-ia spec §1.3·§2, #695).
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";

/** 한 응답이 싣는 줄 수의 상한이다. 최근 순으로 자른다. 숨긴 줄도 따로 같은 상한이다. */
export const maxOperatorNotes = 200;

/** 기록 글의 글자 수 상한이다. DB check(`operator_note_body_length`)와 같은 값이다. */
export const maxOperatorNoteBodyLength = 1000;

/** 연락 방법이다. `phone` 전화, `message` 문자·카톡, `memo` 연락 없이 적어 두는 메모. */
export const operatorNoteChannelSchema = z.enum(["phone", "message", "memo"]).meta({ id: "OperatorNoteChannel" });

/** 앞뒤 공백을 지운 뒤 1자 이상이다. 공백만 남긴 기록은 판에 빈 줄로 남는다. */
export const operatorNoteBodySchema = z.string().trim().min(1).max(maxOperatorNoteBodyLength);

/**
 * 기록 한 줄이다. 처리자는 principal 번호다 — 운영자 이름 표가 따로 없고, 화면은 `운영자`로 쓴다.
 * 다시 연락할 날은 이 기록과 같은 거래에서 날이 바뀌었을 때만 싣는다(`null` = 그때 날을 비웠다(`정하지 않음`)).
 */
export const operatorNoteSchema = z.strictObject({
  noteId: positiveBigintTextSchema,
  channel: operatorNoteChannelSchema,
  body: z.string().min(1).max(maxOperatorNoteBodyLength),
  writtenAt: instantTextSchema,
  writtenByPrincipalId: positiveBigintTextSchema,
  followUp: z.discriminatedUnion("changed", [
    z.strictObject({ changed: z.literal(false) }),
    z.strictObject({ changed: z.literal(true), nextContactOn: kstDateTextSchema.nullable() }),
  ]),
}).meta({ id: "OperatorNote" });

/** 숨긴 줄이다. 숨기기는 글만 감추므로 글을 싣지 않고, 언제 누가 숨겼는지를 싣는다. */
export const operatorRetractedNoteSchema = z.strictObject({
  noteId: positiveBigintTextSchema,
  channel: operatorNoteChannelSchema,
  writtenAt: instantTextSchema,
  writtenByPrincipalId: positiveBigintTextSchema,
  retractedAt: instantTextSchema,
  retractedByPrincipalId: positiveBigintTextSchema,
}).meta({ id: "OperatorRetractedNote" });

/**
 * 판 하나다. 지금 다시 연락할 날(`null`이면 잡힌 날 없음)과 오늘(KST)을 함께 실어, 화면이 "오늘이거나 지난 날이면 새로 골라야 한다"를
 * 서버와 같은 날짜로 판단하게 한다.
 */
export const operatorNoteBoardSchema = z.strictObject({
  items: z.array(operatorNoteSchema).max(maxOperatorNotes),
  retracted: z.array(operatorRetractedNoteSchema).max(maxOperatorNotes),
  nextContactOn: kstDateTextSchema.nullable(),
  today: kstDateTextSchema,
  asOf: instantTextSchema,
}).meta({ id: "OperatorNoteBoardV1Response" });

/** 고객 검색어로 기록 글에만 걸린 고객의 상한이다. 운영자 한 명 규모에서는 닿지 않고, 넘으면 최근 기록 순으로 자른다. */
export const maxOperatorNoteMatches = 200;

/** 고객 목록 검색어다. 목록과 같은 검색어 칸이고, 앞뒤 공백은 서버가 걷는다. */
export const operatorCustomerNoteMatchQuerySchema = z.strictObject({
  q: z.string().min(1).max(100),
}).meta({ id: "OperatorCustomerNoteMatchQuery" });

/**
 * 고객 목록 줄에 붙일 기록 조각의 재료다. 검색어가 고객의 다른 칸(이름·상호·사업자번호·메일·입금자·이용권 메모)에는 없고 숨기지 않은 고객
 * 연락 기록 글에만 있을 때, 걸린 가장 최근 줄 하나다. 기록 글로만 걸린 줄은 왜 나왔는지 보이지 않으므로 그때만 싣는다(spec §1.1).
 * 조각을 자르는 일은 화면이 한다 — 검색어 위치에 맞춰 자르는 것은 표시다.
 */
export const operatorCustomerNoteMatchSchema = z.strictObject({
  workspaceId: positiveBigintTextSchema,
  note: operatorNoteSchema.pick({ noteId: true, channel: true, body: true, writtenAt: true }),
}).meta({ id: "OperatorCustomerNoteMatch" });

export const operatorCustomerNoteMatchesSchema = z.strictObject({
  items: z.array(operatorCustomerNoteMatchSchema).max(maxOperatorNoteMatches),
}).meta({ id: "OperatorCustomerNoteMatchesV1Response" });

/**
 * 남기기와 함께 다시 연락할 날을 어떻게 할지다. `keep` 그대로, `clear` 날 비우기, `set` 새 날.
 * 지금 날이 오늘이거나 지났으면 `keep`을 받지 않는다 — 지난 약속을 모르고 넘기지 않게 새 날이나 날 비우기를 꼭 고르게 한다(spec §1.3).
 */
export const operatorFollowUpChoiceSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("keep") }),
  z.strictObject({ kind: z.literal("clear") }),
  z.strictObject({ kind: z.literal("set"), on: kstDateTextSchema }),
]).meta({ id: "OperatorFollowUpChoice" });

/** 같은 `requestId`를 다시 보내면 처음 남긴 줄을 돌려준다(두 번 눌러도 한 줄). */
export const addOperatorNoteCommandSchema = z.strictObject({
  requestId: z.uuid(),
  channel: operatorNoteChannelSchema,
  body: operatorNoteBodySchema,
  followUp: operatorFollowUpChoiceSchema,
}).meta({ id: "AddOperatorNoteCommand" });

export type OperatorNoteChannel = z.infer<typeof operatorNoteChannelSchema>;
export type OperatorNote = z.infer<typeof operatorNoteSchema>;
export type OperatorRetractedNote = z.infer<typeof operatorRetractedNoteSchema>;
export type OperatorNoteBoard = z.infer<typeof operatorNoteBoardSchema>;
export type OperatorFollowUpChoice = z.infer<typeof operatorFollowUpChoiceSchema>;
export type AddOperatorNoteCommand = z.infer<typeof addOperatorNoteCommandSchema>;
export type OperatorCustomerNoteMatch = z.infer<typeof operatorCustomerNoteMatchSchema>;
export type OperatorCustomerNoteMatchQuery = z.output<typeof operatorCustomerNoteMatchQuerySchema>;

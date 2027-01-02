/**
 * @module 책임: 운영자가 통화하면서 보는 글(차례대로 하는 말과, 상대의 말에 하는 답)의 공개 표현과 저장 명령을 소유한다(ADR 0158).
 *
 * 저장소가 공개라 글의 내용은 여기에도 시험에도 적지 않는다. 글 안의 빈자리(`{…}`)는 화면이 채우고, 계약은 글로만 다룬다.
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { operatorCallResultSchema } from "./firm-call.resource";

/** 글을 고치는 화면이 더 적을 수 없는 자리를 미리 알리도록 길이와 수의 끝을 함께 내놓는다. */
export const operatorCallScriptLimits = { steps: 6, replies: 24, title: 40, heard: 60, text: 600 } as const;

const sentence = z.string().trim().min(1).max(operatorCallScriptLimits.text);

/** 차례대로 하는 말이다. 배열의 차례가 곧 말하는 차례다. */
const stepSchema = z.strictObject({ title: z.string().trim().min(1).max(operatorCallScriptLimits.title), text: sentence });

/** 상대의 말과 그때 하는 답이다. `result`가 있으면 답한 뒤 그 결과로 바로 통화를 끝낼 수 있다. */
const replySchema = z.strictObject({
  heard: z.string().trim().min(1).max(operatorCallScriptLimits.heard),
  text: sentence,
  result: operatorCallResultSchema.nullable(),
});

export const operatorCallScriptSchema = z.strictObject({
  steps: z.array(stepSchema).min(1).max(operatorCallScriptLimits.steps),
  replies: z.array(replySchema).max(operatorCallScriptLimits.replies),
}).meta({ id: "OperatorCallScript" });

/** 지금 글이다. 누가 언제 바꿨는지를 함께 싣는다. */
export const operatorCallScriptRevisionSchema = z.strictObject({
  changeId: positiveBigintTextSchema,
  script: operatorCallScriptSchema,
  changedAt: instantTextSchema,
  changedByPrincipalId: positiveBigintTextSchema,
}).meta({ id: "OperatorCallScriptRevision" });

/** 고치기 시작한 글의 번호를 함께 보낸다. 처음 쓰는 글이면 null이다. */
export const setOperatorCallScriptCommandSchema = z.strictObject({
  basedOnChangeId: positiveBigintTextSchema.nullable(),
  script: operatorCallScriptSchema,
}).meta({ id: "SetOperatorCallScriptCommand" });

/** `changed-meanwhile`은 고치는 사이에 다른 운영자가 저장한 것이다. 저장하지 않고 지금 글을 돌려준다. */
export const operatorCallScriptSaveOutcomeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("saved"), current: operatorCallScriptRevisionSchema }),
  z.strictObject({ kind: z.literal("changed-meanwhile"), current: operatorCallScriptRevisionSchema }),
]).meta({ id: "OperatorCallScriptSaveOutcome" });

export type OperatorCallScript = z.infer<typeof operatorCallScriptSchema>;
export type OperatorCallScriptRevision = z.infer<typeof operatorCallScriptRevisionSchema>;
export type SetOperatorCallScriptCommand = z.infer<typeof setOperatorCallScriptCommandSchema>;
export type OperatorCallScriptSaveOutcome = z.infer<typeof operatorCallScriptSaveOutcomeSchema>;

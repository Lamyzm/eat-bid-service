/** @module 책임: 운영자가 학습 맞춤 스위치를 읽고 켜고 끌 때 주고받는 스위치·명령·결과의 공개 표현을 소유한다(ADR 0076 결정 7). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { supplierFirmSchema } from "../../../values/supplier-firm";
import { operatorWorkspaceSchema } from "./market-seat.resource";

/**
 * 켜진 스위치 한 줄이다. 워크스페이스마다 켜진 줄은 하나다. `linked`는 지금 그 워크스페이스의 등록 사업자가 서버 대조로 이 업체에
 * 이어지는지다 — 켠 뒤 등록이 바뀌어 끊기면 넣을 공고는 지금 계산식으로 물러서므로, 운영자가 그 사실을 이 목록에서 본다.
 */
export const operatorLearnedPickSwitchSchema = z.strictObject({
  workspace: operatorWorkspaceSchema.pick({ workspaceId: true, name: true }),
  firm: supplierFirmSchema,
  enabledAt: instantTextSchema,
  enabledByPrincipalId: positiveBigintTextSchema,
  linked: z.boolean(),
}).meta({ id: "OperatorLearnedPickSwitch" });

export const enableLearnedPickCommandSchema = z.strictObject({
  workspaceId: positiveBigintTextSchema,
  supplierPartyId: positiveBigintTextSchema,
}).meta({ id: "EnableLearnedPickCommand" });

/**
 * 저장하지 못한 이유다. 409 대신 성공 응답 안의 결과로 돌려준다 — 공개 Problem code가 상태마다 하나라 "이미 어느 업체가
 * 켜져 있는지"를 말할 수 없다(시장 자리 명령과 같은 이유).
 */
export const learnedPickSwitchRejectionSchema = z.discriminatedUnion("reason", [
  // 이 워크스페이스에 다른 업체가 이미 켜져 있다. 학습 맞춤은 업체 하나의 한 장만 검증됐다(ADR 0076 결정 7).
  z.strictObject({ reason: z.literal("workspace-has-enabled-firm"), enabledSupplierPartyId: positiveBigintTextSchema }),
  // 그 워크스페이스의 등록 사업자 가운데 이 업체로 이어지는 것이 없다.
  z.strictObject({ reason: z.literal("firm-not-linked") }),
  // 끌 스위치가 없다.
  z.strictObject({ reason: z.literal("not-enabled") }),
]).meta({ id: "LearnedPickSwitchRejection" });

export const learnedPickSwitchCommandResultSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("enabled"), switch: operatorLearnedPickSwitchSchema }),
  z.strictObject({ kind: z.literal("disabled"), disabledAt: instantTextSchema }),
  z.strictObject({ kind: z.literal("rejected"), rejection: learnedPickSwitchRejectionSchema }),
]).meta({ id: "LearnedPickSwitchCommandResult" });

export type OperatorLearnedPickSwitch = z.infer<typeof operatorLearnedPickSwitchSchema>;
export type EnableLearnedPickCommand = z.infer<typeof enableLearnedPickCommandSchema>;
export type LearnedPickSwitchRejection = z.infer<typeof learnedPickSwitchRejectionSchema>;
export type LearnedPickSwitchCommandResult = z.infer<typeof learnedPickSwitchCommandResultSchema>;

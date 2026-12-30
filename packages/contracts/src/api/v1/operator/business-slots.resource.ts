/** @module 책임: 운영자가 계정의 사업장 칸 수를 보고 바꿀 때 주고받는 칸 수·바꾼 기록·명령의 공개 표현을 소유한다(ADR 0146). */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { maxRegisteredBusinesses } from "../me/business.resource";

/** 칸 수의 위쪽이다. 계정 하나가 등록할 수 있는 사업장 수와 같다 — 그보다 큰 칸 수는 뜻이 없다. */
export const maxBusinessSlots = maxRegisteredBusinesses;

/**
 * 계정이 등록하기로 한 사업장 수다.
 * 등록된 사업장 수보다 작은 값도 받는다. 그 계정은 칸을 넘은 상태로 보이고 등록과 값은 그대로다(PDR-0044 결정 2·3).
 */
export const businessSlotCountSchema = z.number().int().min(1).max(maxBusinessSlots).meta({ id: "BusinessSlotCount" });

/** 한 응답이 싣는 바꾼 기록의 상한이다. 새것부터 싣고 넘친 옛 기록은 뺀다. */
export const maxBusinessSlotChanges = 200;

/** 칸 수를 바꾼 기록 한 줄이다. 바꾸기 전 값이 null이면 그때까지 정한 적이 없었다. */
export const businessSlotChangeSchema = z.strictObject({
  slots: businessSlotCountSchema,
  previousSlots: businessSlotCountSchema.nullable(),
  changedAt: instantTextSchema,
  actorPrincipalId: positiveBigintTextSchema,
}).meta({ id: "BusinessSlotChange" });

/**
 * 계정 하나의 사업장 칸 수다. `slots`가 null이면 운영자가 정한 적이 없는 계정이고, 칸을 넘었는지 묻지 않는다.
 * 고객용 응답에는 싣지 않는다(PDR-0044 결정 4).
 */
export const operatorBusinessSlotsSchema = z.strictObject({
  workspaceId: positiveBigintTextSchema,
  slots: businessSlotCountSchema.nullable(),
  activeBusinessCount: nonNegativeCountSchema,
  // 새것부터다.
  changes: z.array(businessSlotChangeSchema).max(maxBusinessSlotChanges),
  asOf: instantTextSchema,
}).meta({ id: "OperatorBusinessSlots" });

/** 칸 수를 통째로 바꾼다. 지금과 같은 수면 기록을 더하지 않는다. 행위자는 세션에서 온다. */
export const setOperatorBusinessSlotsCommandSchema = z.strictObject({
  slots: businessSlotCountSchema,
}).meta({ id: "SetOperatorBusinessSlotsCommand" });

export type OperatorBusinessSlots = z.infer<typeof operatorBusinessSlotsSchema>;
export type SetOperatorBusinessSlotsCommand = z.infer<typeof setOperatorBusinessSlotsCommandSchema>;

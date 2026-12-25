/** @module 책임: 운영자가 지역마다 받을 고객 사업장 수를 보고 바꿀 때 주고받는 지역별 수·바꾼 기록·명령의 공개 표현을 소유한다(ADR 0146). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { eligibilityAreaSchema, maxEligibilityAreaSelection } from "../../../values/eligibility-area";

/**
 * 지역 하나에 받을 고객 사업장 수의 위쪽 끝이다. 실제로 쓰는 수보다 훨씬 커서 잘못 친 큰 수만 거른다. DB의
 * `eligibility_area_capacity_change_capacity_range`가 같은 수를 따로 적으므로 이 값을 바꾸면 함께 바꾼다.
 */
export const maxAreaCapacity = 50;

/** 지역 하나에 받을 고객 사업장 수다. 막는 기준이 아니라 켜기 전에 운영자가 보는 수다(PDR-0044 결정 4). */
export const areaCapacitySchema = z.number().int().min(1).max(maxAreaCapacity).meta({ id: "AreaCapacity" });

/** 한 응답이 싣는 바꾼 기록의 상한이다. 새것부터 싣고 넘친 옛 기록은 뺀다. */
export const maxAreaCapacityChanges = 200;

/** 운영자가 수를 정한 지역 한 줄이다. 지역은 eaT 참가제한지역 코드다. */
export const operatorAreaCapacitySchema = z.strictObject({
  eligibilityArea: eligibilityAreaSchema,
  capacity: areaCapacitySchema,
}).meta({ id: "OperatorAreaCapacity" });

/** 받을 수를 바꾼 기록 한 줄이다. 바꾸기 전 값이 null이면 그때까지 정한 적이 없어 기본값을 쓰던 지역이다. */
export const areaCapacityChangeSchema = z.strictObject({
  eligibilityArea: eligibilityAreaSchema,
  capacity: areaCapacitySchema,
  previousCapacity: areaCapacitySchema.nullable(),
  changedAt: instantTextSchema,
  actorPrincipalId: positiveBigintTextSchema,
}).meta({ id: "AreaCapacityChange" });

/** 받을 수를 바꾼다. 지금 쓰는 수(정한 적이 없으면 기본값)와 같으면 기록을 더하지 않는다. 행위자는 세션에서 온다. */
export const setOperatorAreaCapacityCommandSchema = z.strictObject({
  capacity: areaCapacitySchema,
}).meta({ id: "SetOperatorAreaCapacityCommand" });

/**
 * 지역마다 받을 수다. `items`에는 운영자가 정한 지역만 있고 나머지 지역은 `defaultCapacity`를 쓴다. 정한 수와 기본값을 섞어 채우지
 * 않는 까닭은 화면이 어느 지역을 사람이 정했는지 말해야 하기 때문이다.
 */
export const operatorAreaCapacitiesSchema = z.strictObject({
  defaultCapacity: areaCapacitySchema,
  // 코드 순이다.
  items: z.array(operatorAreaCapacitySchema).max(maxEligibilityAreaSelection),
  // 새것부터다.
  changes: z.array(areaCapacityChangeSchema).max(maxAreaCapacityChanges),
  asOf: instantTextSchema,
}).meta({ id: "OperatorAreaCapacities" });

export type OperatorAreaCapacities = z.infer<typeof operatorAreaCapacitiesSchema>;
export type SetOperatorAreaCapacityCommand = z.infer<typeof setOperatorAreaCapacityCommandSchema>;

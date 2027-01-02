/**
 * @module 책임: 업체마다 같은 공고에서 실제 낙찰과 추천값의 재생 낙찰을 견준 수의 공개 표현을 소유한다(ADR 0162).
 *
 * 모든 수는 업체가 넣은 공고 가운데 추천값을 셈할 수 있었던 공고(`comparedBidCount`) 안에서 센다. `actualAwardCount`는 업체의 전체 낙찰 수가 아니라
 * 그 공고들 안의 실제 낙찰 수라서 `operatorListedFirmSchema.awardedCount`와 견주거나 섞지 않는다.
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { averageAwardCountTextSchema, nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { maxOperatorListedFirms } from "./firm-list.resource";

/** 업체 하나의 달별 줄 상한이다. 지금 발행은 12달이고, 기간을 늘려 다시 넣어도 두 해까지 받는다. */
export const maxOperatorFirmValueComparisonMonths = 24;

const countFields = z.strictObject({
  comparedBidCount: nonNegativeCountSchema,
  actualAwardCount: nonNegativeCountSchema,
  replayAwardCount: nonNegativeCountSchema,
  // 공고마다의 낙찰 확률을 더한 값이다. 서버가 한 번만 반올림하므로 화면은 달의 값을 더해 합계를 만들지 않는다.
  expectedAwardCount: averageAwardCountTextSchema,
});

/** 지금 발행이 센 기간(개찰 달, 양 끝 포함)과 셈한 시각이다. */
export const operatorFirmValueComparisonPublicationSchema = z.strictObject({
  fromMonth: kstMonthTextSchema,
  throughMonth: kstMonthTextSchema,
  computedAt: instantTextSchema,
}).meta({ id: "OperatorFirmValueComparisonPublication" });

/** 업체 한 곳의 기간 합계다. */
export const operatorFirmValueComparisonSchema = countFields.safeExtend({
  supplierPartyId: positiveBigintTextSchema,
}).meta({ id: "OperatorFirmValueComparison" });

/** 개찰 달 하나의 수다. 셈한 공고가 없는 달은 싣지 않으며, 실리지 않은 달은 낙찰 0건이 아니다. */
export const operatorFirmValueComparisonMonthSchema = countFields.safeExtend({
  month: kstMonthTextSchema,
}).meta({ id: "OperatorFirmValueComparisonMonth" });

/** `publication`이 null이면 아직 넣은 발행이 없다는 뜻이고 견줄 업체가 없다는 뜻이 아니다. */
export const operatorFirmValueComparisonListSchema = z.strictObject({
  publication: operatorFirmValueComparisonPublicationSchema.nullable(),
  firms: z.array(operatorFirmValueComparisonSchema).max(maxOperatorListedFirms),
}).meta({ id: "OperatorFirmValueComparisonListV1Response" });

/**
 * 업체 하나의 합계와 달별 수다. 수가 없으면 까닭을 가른다. `not-published`는 아직 넣은 발행이 없는 것이고, `no-comparable-notice`는 발행은 있지만 이
 * 업체에 셈할 수 있는 공고가 없는 것이다.
 */
export const operatorFirmValueComparisonDetailSchema = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("compared"),
    publication: operatorFirmValueComparisonPublicationSchema,
    total: operatorFirmValueComparisonSchema,
    // 앞선 달부터다.
    months: z.array(operatorFirmValueComparisonMonthSchema).min(1).max(maxOperatorFirmValueComparisonMonths),
  }),
  z.strictObject({ status: z.literal("not-published") }),
  z.strictObject({ status: z.literal("no-comparable-notice"), publication: operatorFirmValueComparisonPublicationSchema }),
]).meta({ id: "OperatorFirmValueComparisonV1Response" });

export type OperatorFirmValueComparisonPublication = z.infer<typeof operatorFirmValueComparisonPublicationSchema>;
export type OperatorFirmValueComparison = z.infer<typeof operatorFirmValueComparisonSchema>;
export type OperatorFirmValueComparisonMonth = z.infer<typeof operatorFirmValueComparisonMonthSchema>;
export type OperatorFirmValueComparisonListV1Response = z.infer<typeof operatorFirmValueComparisonListSchema>;
export type OperatorFirmValueComparisonV1Response = z.infer<typeof operatorFirmValueComparisonDetailSchema>;

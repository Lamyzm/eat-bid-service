/**
 * @module 책임: 운영자가 전국 업체를 한 화면에서 견줄 때 쓰는 업체 한 줄(지난달까지 12달의 합계와 목록에서의 자리)과 목록을 나누는 기준의 공개 표현을
 * 소유한다(ADR 0157).
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { auctionItemAtomSchema } from "../../../values/auction-item";
import { maxEligibilityAreaSelection } from "../../../values/eligibility-area";
import { moneyWireSchema } from "../../../values/money";
import { ratioWireSchema } from "../../../values/rate";
import { supplierFirmSchema } from "../../../values/supplier-firm";

/** 한 응답이 싣는 업체의 상한이다. 12달에 한 번이라도 넣은 업체 모두라 지금의 몇 배까지 받는다. 넘으면 응답이 통째로 거절된다. */
export const maxOperatorListedFirms = 30_000;
/** 업체들의 주 지역과 기준이 빼는 지역을 합친 것이라 전국의 자리 지역 수보다 넉넉해야 한다. 지역 고르기의 상한을 쓰면 지역이 늘 때 목록 전체가 실패한다. */
export const maxOperatorFirmListAreas = 1_000;

/**
 * 참여 업체 평균처럼 소수 첫째 자리로 적는 낙찰 수다. 서버가 반올림하지 않은 합에서 한 번만 반올림한다. 화면이 다시 반올림하거나 이 글끼리 더하면 다른
 * 화면의 같은 수와 달라진다.
 */
export const averageAwardCountTextSchema = z.string()
  .max(9)
  .regex(/^(?:0|[1-9][0-9]{0,6})\.[0-9]$/)
  .meta({
    id: "AverageAwardCountText",
    description: "Expected award count rounded once by the server to exactly one fractional digit.",
  });

/** 하한율에 곱하는 배수다. 1이면 하한율 그대로라 1보다 커야 한다. */
export const floorMultiplierTextSchema = z.string()
  .length(6)
  .regex(/^(?:1\.(?!0000$)[0-9]{4}|[2-9]\.[0-9]{4})$/)
  .meta({
    id: "FloorMultiplierText",
    description: "Multiplier applied to an auction's floor rate, above 1.0000 with exactly four fractional digits.",
  });

/** 기준이 되는 몫이다. 0이면 아무것도 가르지 못하므로 받지 않는다. */
const thresholdShareSchema = ratioWireSchema.safeExtend({
  value: z.string().length(8).regex(/^(?:0\.(?!000000$)[0-9]{6}|1\.000000)$/),
}).meta({ id: "ThresholdShare", description: "A ratio above 0.000000 and at most 1.000000 used as a list threshold." });

/** 기준이 되는 평균 낙찰 수다. 0이면 평균이 거의 없는 업체까지 견주게 되므로 받지 않는다. */
const thresholdAwardCountTextSchema = z.string()
  .max(7)
  .regex(/^(?:[1-9][0-9]{0,4}\.[0-9]|0\.[1-9])$/)
  .meta({ id: "ThresholdAwardCountText", description: "An average award count above 0.0 used as a list threshold." });

/**
 * 목록을 나누고 거르는 기준이다. 저장소가 공개라 숫자를 코드에 두지 않고 운영자가 적는다.
 *
 * - `minimumBidCount`: 투찰이 이만큼이면 `많이 넣는 업체`다.
 * - `minimumAverageAwardCount`: 참여 업체 평균이 이만큼이어야 낙찰을 평균과 견준다.
 * - `awardShareBelow`: 낙찰이 평균의 이 몫보다 적으면 `낙찰이 적은 업체`다.
 * - `activeWithinDays`: 기간 끝날까지 이 날수 안에 넣은 공고가 있어야 지금도 넣는 업체다.
 * - `highBidFloorMultiplier`: 하한율에 이 배수를 곱한 값보다 높은 투찰을 따로 센다. 밤 build가 세므로 바꾼 뒤 다음 build부터 반영된다.
 * - `singleSeatShare`: 넣은 공고의 이 몫 이상이 한 지역이고, 품목을 아는 공고의 이 몫 이상이 한 품목이면 그 자리에만 넣는 업체다.
 * - `excludedAreaCodeValueIds`: 가장 많이 넣은 자리 지역이 이 가운데 하나인 업체는 목록에서 뺀다.
 * - `recommendableShareBelow`: 넣은 공고 가운데 추천을 받을 수 있는 공고의 몫이 이보다 적은 업체는 목록에서 뺀다. null이면 이 조건으로는 빼지 않는다.
 */
const firmListRuleFields = z.strictObject({
  minimumBidCount: z.number().int().min(1).max(1_000_000),
  minimumAverageAwardCount: thresholdAwardCountTextSchema,
  awardShareBelow: thresholdShareSchema,
  activeWithinDays: z.number().int().min(1).max(366),
  highBidFloorMultiplier: floorMultiplierTextSchema,
  singleSeatShare: thresholdShareSchema,
  excludedAreaCodeValueIds: z.array(positiveBigintTextSchema).max(maxEligibilityAreaSelection),
});

/** 기준 전체를 바꾸는 명령이라 빼먹은 칸을 전 값으로 메우지 않는다. 정하지 않는 기준은 null로 적는다. */
export const operatorFirmListRuleCommandSchema = firmListRuleFields.safeExtend({
  recommendableShareBelow: thresholdShareSchema.nullable(),
}).meta({ id: "SetOperatorFirmListRuleCommand" });

export const operatorFirmListRuleSchema = firmListRuleFields.safeExtend({
  // 목록에서는 `include=recommendable-bids`로 물은 요청에만 싣는다.
  recommendableShareBelow: thresholdShareSchema.nullable().optional(),
  changedAt: instantTextSchema,
}).meta({ id: "OperatorFirmListRule" });

/**
 * 무엇을 파는 업체인지다. `known`은 품목이 하나인 공고가 충분한 업체이고, 여러 품목을 함께 사는 공고에도 넣을 수 있다. `several`은 품목이 하나인 공고는
 * 적고 여러 품목 공고가 충분한 업체, `unknown`은 둘 다 적어 말할 수 없는 업체다.
 */
export const operatorListedFirmItemsSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("known"), items: z.array(auctionItemAtomSchema).min(1).max(2) }),
  z.strictObject({ kind: z.literal("several") }),
  z.strictObject({ kind: z.literal("unknown") }),
]).meta({ id: "OperatorListedFirmItems" });

/**
 * 처음에 목록에서 빼 두는 까닭이다. 화면이 까닭마다 켜고 끄며, 이름으로 찾을 때는 뺀 업체도 나온다.
 *
 * `customer`(우리 고객), `declined`(전화하지 않을 업체), `inactive`(요즘 넣은 공고가 없음), `few-recommendable`(추천을 받을 수 있는 공고가 적음),
 * `excluded-area`(빼기로 한 지역에 넣음), `occupied-seat`(고객이 있는 자리에만 넣음)다. 뒤의 넷은 기준을 정해야 나온다. `few-recommendable`은
 * `include=recommendable-bids`로 물은 요청에만 싣는다.
 */
export const operatorFirmSetAsideReasonSchema = z.enum([
  "customer",
  "declined",
  "inactive",
  "few-recommendable",
  "excluded-area",
  "occupied-seat",
]).meta({ id: "OperatorFirmSetAsideReason" });

/**
 * 기준으로 나눈 자리다. 낙찰과 평균을 견줄 때는 너무 높게 넣은 투찰을 빼고, 화면에 적는 수는 빼지 않은 수다.
 *
 * - `awardedFew`: 낙찰이 평균보다 적은 업체다. 높은 투찰을 세지 않은 build면 가를 수 없어 null이다.
 * - `awardedPercentOfAverage`: 낙찰이 평균의 몇 퍼센트인지다. 높은 투찰 때문에 적어 보일 뿐인 업체와 아직 가를 수 없는 업체는 null이고, 화면은 평균과
 *   견주는 막대를 그리지 않는다.
 */
export const operatorListedFirmStandingSchema = z.strictObject({
  bidsMany: z.boolean(),
  awardedFew: z.boolean().nullable(),
  awardedPercentOfAverage: nonNegativeCountSchema.nullable(),
}).meta({ id: "OperatorListedFirmStanding" });

/**
 * eatbid 추천을 받을 수 있는 공고에 넣은 투찰과, 하한율을 몰라 받을 수 있는지 말할 수 없는 투찰이다. 둘 다 `bidCount`에 든 수라 비율의 분모는
 * `bidCount`에서 모르는 수를 뺀 것이다.
 */
export const operatorRecommendableBidsSchema = z.strictObject({
  bidCount: nonNegativeCountSchema,
  unknownFloorBidCount: nonNegativeCountSchema,
}).meta({ id: "OperatorRecommendableBids" });

/**
 * 추천을 받을 수 있는 공고의 수와 그 기준을 함께 묻는다. 배포가 겹치는 동안의 옛 화면은 모르는 key가 있으면 읽지 못하므로 물은 요청에만 싣는다
 * (time-and-value-contracts §7). 이 query가 없던 서버는 목록과 통화 재료의 query를 읽지 않아 400이 아니라 무시한다.
 */
export const operatorRecommendableBidsQuerySchema = z.strictObject({
  include: z.literal("recommendable-bids").optional(),
}).meta({ id: "OperatorRecommendableBidsQuery" });

/** 지난달까지 12달 동안 한 번이라도 넣은 업체 한 곳이다. 세는 공고는 결과가 정해진 것뿐이라 유찰은 투찰 수에도 들지 않는다. */
export const operatorListedFirmSchema = supplierFirmSchema.pick({ supplierPartyId: true, supplierLabel: true }).safeExtend({
  bidCount: nonNegativeCountSchema,
  awardedCount: nonNegativeCountSchema,
  // 넣은 공고마다 `1 ÷ 참여 업체 수`를 더한 값이다. 그 공고들의 낙찰을 참여 업체가 고르게 나눴다면 받았을 수다.
  averageAwardCount: averageAwardCountTextSchema,
  // 낙찰 업체 바로 다음으로 낮은 값을 넣어 놓친 공고다.
  nextRankCount: nonNegativeCountSchema,
  belowFloorCount: nonNegativeCountSchema,
  // 금액을 관측하지 못한 낙찰이 있으면 합을 모르므로 null이다. 낙찰이 없으면 0원이다.
  awardedAmount: moneyWireSchema.nullable(),
  lastOpenedOn: kstDateTextSchema,
  // 너무 높게 넣은 투찰과 그 가운데 낙찰이다. 기준을 정하지 않아 세지 않았으면 null이고 0건이 아니다.
  highBids: z.strictObject({ bidCount: nonNegativeCountSchema, awardedCount: nonNegativeCountSchema }).nullable(),
  // `include=recommendable-bids`로 물은 요청에만 싣는다. 세기 전의 build면 null이고 0건이 아니다.
  recommendableBids: operatorRecommendableBidsSchema.nullable().optional(),
  // 가장 많이 넣은 자리 지역이다. 도 `전체`로 열린 공고에만 넣었으면 null이다.
  mainAreaCodeValueId: positiveBigintTextSchema.nullable(),
  items: operatorListedFirmItemsSchema,
  // 기준을 정하지 않았으면 null이다.
  standing: operatorListedFirmStandingSchema.nullable(),
  setAside: z.array(operatorFirmSetAsideReasonSchema).max(operatorFirmSetAsideReasonSchema.options.length),
}).meta({ id: "OperatorListedFirm" });

export type OperatorRecommendableBidsQuery = z.output<typeof operatorRecommendableBidsQuerySchema>;
export type OperatorFirmListRuleCommand = z.infer<typeof operatorFirmListRuleCommandSchema>;
export type OperatorFirmListRule = z.infer<typeof operatorFirmListRuleSchema>;
export type OperatorListedFirmItems = z.infer<typeof operatorListedFirmItemsSchema>;
export type OperatorFirmSetAsideReason = z.infer<typeof operatorFirmSetAsideReasonSchema>;
export type OperatorListedFirmStanding = z.infer<typeof operatorListedFirmStandingSchema>;
export type OperatorListedFirm = z.infer<typeof operatorListedFirmSchema>;

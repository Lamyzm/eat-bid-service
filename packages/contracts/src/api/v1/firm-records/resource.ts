/**
 * @module 책임: 링크를 받은 사람이 로그인 없이 보는 업체 한 곳의 투찰 기록 표현을 소유한다(ADR 0163).
 *
 * 받는 사람이 누구인지 모르는 응답이라 그 업체의 공개 개찰 결과와 그 합계만 싣는다. 다른 업체의 이름, 운영자가 적은 글, 우리 고객인지, 업체와 공고의 내부
 * 번호, 값을 셈한 모델은 싣지 않는다. 운영자 계약의 schema를 `pick`하지 않는 까닭도 같다. 운영자 쪽에 key가 늘 때 여기로 새지 않아야 한다.
 */
import { z } from "zod";

import { kstDateTextSchema, kstMonthTextSchema } from "../../../atoms/calendar";
import { averageAwardCountTextSchema, nonNegativeCountSchema } from "../../../atoms/count";
import { phoneNumberTextSchema } from "../../../atoms/phone-number";
import { moneyWireSchema } from "../../../values/money";
import { baseRelativeBidRateWireSchema, percentagePointDifferenceWireSchema } from "../../../values/rate";

/** 기록의 기간은 지난달까지 12달이다. */
export const firmRecordMonthCount = 12;
/** 바로 다음 순위 공고를 싣는 줄 수의 상한이다. 건수는 `nextRankCount`가 말하므로 넘쳐도 수는 틀리지 않는다. */
export const maxFirmRecordNextRanks = 500;

/** 가운데 세 자리를 가린 사업자번호다. */
const maskedBusinessNumberSchema = z.string().length(12).regex(/^[0-9]{3}-[0-9]{2}-\*{3}[0-9]{2}$/).meta({
  id: "MaskedBusinessNumberText",
  description: "Hyphenated Korean business registration number whose sixth to eighth digits are masked.",
  example: "900-00-***16",
});

export const firmRecordHolderSchema = z.strictObject({
  /** 관측한 상호가 없으면 null이다. */
  name: z.string().min(1).max(200).nullable(),
  maskedBusinessNumber: maskedBusinessNumberSchema.nullable(),
}).meta({ id: "FirmRecordHolder" });

/** 첫날과 끝날을 모두 포함하는 KST 개찰일이다. */
export const firmRecordPeriodSchema = z.strictObject({
  fromKst: kstDateTextSchema,
  throughKst: kstDateTextSchema,
}).meta({ id: "FirmRecordPeriod" });

const noticeCounts = z.strictObject({
  bidCount: nonNegativeCountSchema,
  awardedCount: nonNegativeCountSchema,
  belowFloorCount: nonNegativeCountSchema,
  // 공고마다 1건을 참여 업체 수로 나눠 더한 값이다.
  averageAwardCount: averageAwardCountTextSchema,
});

export const firmRecordTotalsSchema = noticeCounts.safeExtend({
  nextRankCount: nonNegativeCountSchema,
  // 금액을 모르는 낙찰이 있으면 합도 모르므로 null이다. 낙찰이 없으면 0원이다.
  awardedAmount: moneyWireSchema.nullable(),
}).meta({ id: "FirmRecordTotals" });

export const firmRecordMonthSchema = noticeCounts.safeExtend({ month: kstMonthTextSchema }).meta({ id: "FirmRecordMonth" });

/** 낙찰 업체 바로 다음으로 낮은 값을 넣은 공고 하나다. 두 금액 가운데 모르는 것이 있으면 그 금액과 차이가 null이다. */
export const firmRecordNextRankSchema = z.strictObject({
  openedOn: kstDateTextSchema,
  organizationLabel: z.string().min(1).max(200).nullable(),
  title: z.string().min(1).max(1_000).nullable(),
  rosterSize: nonNegativeCountSchema,
  ownAmount: moneyWireSchema.nullable(),
  awardedAmount: moneyWireSchema.nullable(),
  gapAmount: moneyWireSchema.nullable(),
  ownRate: baseRelativeBidRateWireSchema,
  awardedRate: baseRelativeBidRateWireSchema,
  gapRate: percentagePointDifferenceWireSchema,
}).meta({ id: "FirmRecordNextRank" });

const comparisonCounts = z.strictObject({
  comparedBidCount: nonNegativeCountSchema,
  actualAwardCount: nonNegativeCountSchema,
  eatbidAwardCount: nonNegativeCountSchema,
});

/**
 * 같은 공고에서 센 실제 낙찰과 eatbid 값의 낙찰이다. `actualAwardCount`는 `comparedBidCount` 안에서 센 수라 기간 전체의 낙찰 수가 아니다. 견줄 수 없으면
 * 까닭을 가른다. `not-published`는 아직 셈한 결과가 없는 것이고, `no-comparable-notice`는 이 업체가 견줄 수 있는 공고에 넣지 않은 것이다.
 */
export const firmRecordComparisonSchema = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("compared"),
    total: comparisonCounts,
    // 앞선 달부터이고, 견줄 공고가 없는 달은 싣지 않는다.
    months: z.array(comparisonCounts.safeExtend({ month: kstMonthTextSchema })).min(1).max(firmRecordMonthCount),
  }),
  z.strictObject({ status: z.literal("not-published") }),
  z.strictObject({ status: z.literal("no-comparable-notice") }),
]).meta({ id: "FirmRecordComparison" });

/** 기간에 결과가 정해진 공고가 없으면 `no-notice`다. 링크는 살아 있으므로 링크가 끝난 404와 다르다. */
const recordedSchema = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("recorded"),
    period: firmRecordPeriodSchema,
    totals: firmRecordTotalsSchema,
    // 기간의 모든 달이 앞선 달부터 하나씩 있다. 넣지 않은 달은 0건이다.
    months: z.array(firmRecordMonthSchema).length(firmRecordMonthCount),
    // 낙찰 값과 가까운 차례다.
    nextRanks: z.array(firmRecordNextRankSchema).max(maxFirmRecordNextRanks),
    comparison: firmRecordComparisonSchema,
  }),
  z.strictObject({ status: z.literal("no-notice") }),
]);

export const firmRecordSchema = z.strictObject({
  firm: firmRecordHolderSchema,
  // 운영자가 고객 화면에 적어 둔 번호다. 적지 않았으면 null이고 화면은 전화 칸을 그리지 않는다.
  contactPhoneNumber: phoneNumberTextSchema.nullable(),
  record: recordedSchema,
}).meta({ id: "FirmRecordV1Response" });

export type FirmRecordHolder = z.infer<typeof firmRecordHolderSchema>;
export type FirmRecordPeriod = z.infer<typeof firmRecordPeriodSchema>;
export type FirmRecordTotals = z.infer<typeof firmRecordTotalsSchema>;
export type FirmRecordMonth = z.infer<typeof firmRecordMonthSchema>;
export type FirmRecordNextRank = z.infer<typeof firmRecordNextRankSchema>;
export type FirmRecordComparison = z.infer<typeof firmRecordComparisonSchema>;
export type FirmRecordV1Response = z.infer<typeof firmRecordSchema>;

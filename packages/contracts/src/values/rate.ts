/** @module 책임: percentage-points·ratio 단위를 명시한 비율 wire value 계약을 소유한다. */
import { z } from "zod";

import {
  baseRelativeBidRateTextSchema,
  bidRateTextSchema,
  observedBidRateTextSchema,
  percentagePointDifferenceTextSchema,
  percentagePointsTextSchema,
  ratioTextSchema,
  reservePriceRatioTextSchema,
} from "../atoms/decimal";

export const percentagePointsWireSchema = z.strictObject({
  value: percentagePointsTextSchema,
  unit: z.literal("percentage-points"),
}).meta({ id: "PercentagePoints", description: "A rate expressed on a 100-point scale." });

// 하한율처럼 100 이하인 소수 셋째 자리 계약이다. 낙찰·차순위 관측에는 아래 ObservedBidRate를 쓴다.
export const bidRateWireSchema = z.strictObject({
  value: bidRateTextSchema,
  unit: z.literal("percentage-points"),
}).meta({
  id: "BidRate",
  description: "A bid rate expressed on a 100-point scale with exactly three fractional digits, "
    + "matching numeric(6,3) mart columns.",
});

export const observedBidRateWireSchema = z.strictObject({
  value: observedBidRateTextSchema,
  unit: z.literal("percentage-points"),
}).meta({
  id: "ObservedBidRate",
  description: "A source-computed bid rate on a 100-point scale with exactly three fractional digits; "
    + "may exceed 100. The mart representation is decided where the mart column is owned.",
});

// 같은 `percentage-points` 단위지만 분모가 다르다. 관측 사정률의 분모는 예정가격이고 이 값의
// 분모는 기초금액이다. 두 축을 한 계약으로 묶으면 화면이 다른 분모의 두 수를 나란히 비교하게 된다.
export const baseRelativeBidRateWireSchema = z.strictObject({
  value: baseRelativeBidRateTextSchema,
  unit: z.literal("percentage-points"),
}).meta({
  id: "BaseRelativeBidRate",
  description: "A bid rate measured against the base amount on a 100-point scale with exactly four "
    + "fractional digits, matching numeric(9,4) mart columns.",
});

// 같은 기초금액 축의 두 값 사이 거리다. 값이 아니라 차라서 `BaseRelativeBidRate`에 음수를 허용하지 않고 따로 둔다.
export const percentagePointDifferenceWireSchema = z.strictObject({
  value: percentagePointDifferenceTextSchema,
  unit: z.literal("percentage-points"),
}).meta({
  id: "PercentagePointDifference",
  description: "A signed distance between two base-relative bid rates on a 100-point scale with four fractional digits.",
});

export const ratioWireSchema = z.strictObject({
  value: ratioTextSchema,
  unit: z.literal("ratio"),
}).meta({ id: "Ratio", description: "A rate expressed on a 1.0 scale." });

// 단위 이름은 그대로 ratio다. 값이 1을 넘을 수 있다는 것만 다르며, 0~1로 닫힌 다른 소비자가
// 이 상한을 물려받지 않도록 wire 계약을 나눈다.
export const reservePriceRatioWireSchema = z.strictObject({
  value: reservePriceRatioTextSchema,
  unit: z.literal("ratio"),
}).meta({
  id: "ReservePriceRatio",
  description: "A reserve-price multiplier expressed against the base amount on a 1.0 scale.",
});

export type PercentagePointsWire = z.infer<typeof percentagePointsWireSchema>;
export type BidRateWire = z.infer<typeof bidRateWireSchema>;
export type BaseRelativeBidRateWire = z.infer<typeof baseRelativeBidRateWireSchema>;
export type ObservedBidRateWire = z.infer<typeof observedBidRateWireSchema>;
export type PercentagePointDifferenceWire = z.infer<typeof percentagePointDifferenceWireSchema>;
export type RatioWire = z.infer<typeof ratioWireSchema>;
export type ReservePriceRatioWire = z.infer<typeof reservePriceRatioWireSchema>;

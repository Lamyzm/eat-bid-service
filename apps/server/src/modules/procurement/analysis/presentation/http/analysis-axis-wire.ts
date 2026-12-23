/**
 * @module 책임: 분석 응답들(시간축·분포·달마다 값)이 함께 쓰는 wire 조각 — 축이 붙은 값을 그 축의 값 atom으로, 적용한 기초금액 범위를 금액
 * wire로 — 을 소유한다. 분포 응답을 고치다가 다른 두 응답의 값 atom이 바뀌지 않게 한 자리에 둔다.
 */
import { moneyCodec } from "@eatbid/contracts";
import { z } from "zod";
import { baseRelativeBidRateWire, observedBidRateWire } from "../../../../../platform/http/wire";
import type { AnalysisAxisRate } from "../../../application/analysis-time-series-reader";
import type { BaseAmountRange } from "../../../shared/base-amount-near/application/base-amount-range";

/** 축이 붙은 값을 그 축의 wire로 옮긴다. 사정률은 소수 셋째, 기초금액 대비는 넷째 atom이다. */
export function axisRateWire(value: AnalysisAxisRate | null) {
  if (value === null) return null;
  return value.basis === "base" ? baseRelativeBidRateWire(value.rate) : observedBidRateWire(value.rate);
}

/** 기초금액 범위는 요청이 보냈을 때만 되돌린다. 보내지 않았으면 key를 싣지 않도록 undefined다. */
export function baseAmountRangeWire(range: BaseAmountRange | null) {
  return range === null ? undefined : { min: z.encode(moneyCodec, range.min), max: z.encode(moneyCodec, range.max) };
}

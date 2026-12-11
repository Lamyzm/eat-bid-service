/**
 * @module 책임: 운영자 업체 장부(업체 하나가 넣은 개찰 공고 한 줄씩)의 공개 응답 — 사장님 장부와 같은 줄 사실에 값 종류가 붙은 eatbid
 * 값 칸 — 을 소유한다(#403).
 *
 * 줄 사실(하한·결과·넣은 값)은 사장님 장부 줄과 같은 schema에서 덜어 낸다. 같은 공고가 두 화면에서 다른 값이 되지 않게 하려고
 * 같은 장부 family 안에서만 `omit`·`safeExtend`한다(AGENTS 16).
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { supplierFirmSchema } from "../../../values/supplier-firm";
import {
  auctionLedgerOwnBidSchema,
  auctionLedgerRowSchema,
  auctionLedgerValueSchema,
  maxAuctionLedgerRows,
} from "../me/auction-ledger.response";

/**
 * 운영자 장부의 eatbid 값 칸이다. 이용권과 상관없이 값을 싣는다(ADR 0089 결정 7) — 그래서 사장님 장부의 `outside-pass`가 없다.
 *
 * `learned`는 그 공고의 개찰 달보다 먼저 계산해 둔 학습 맞춤 값이고 `version`은 모형 판(가중치 sha256 앞 12자리)이다. `formula`는
 * 학습 값이 없는 공고에 그 개찰 달 기준 맞춤 창(개찰 달 앞 달들)으로 고른 계산식 값이고 `version`은 계산식 이름이다. 둘 다 개찰 달이
 * 오기 전 자료로만 고른 값이다. 하한율 90이 아니거나 시장 공고가 모자라면 `not-computed`다.
 */
export const operatorFirmLedgerEatbidSchema = z.discriminatedUnion("state", [
  z.strictObject({
    state: z.literal("value"),
    kind: z.enum(["learned", "formula"]),
    value: auctionLedgerValueSchema,
    version: z.string().min(1).max(64),
  }),
  z.strictObject({ state: z.literal("none"), reason: z.literal("not-computed") }),
]).meta({ id: "OperatorFirmLedgerEatbid" });

/** 업체가 넣은 공고만 싣으므로 넣은 값(`own`)은 늘 있다. 사업장이 없는 업체도 보므로 사업장 id가 없다. */
export const operatorFirmLedgerRowSchema = auctionLedgerRowSchema
  .omit({
    businessId: true, own: true, eatbid: true, winner: true, beforePass: true,
    eligibilityAreas: true, withinBusinessArea: true, sourceRosterSize: true,
  })
  .safeExtend({ own: auctionLedgerOwnBidSchema, eatbid: operatorFirmLedgerEatbidSchema })
  .meta({ id: "OperatorFirmLedgerRow" });

/**
 * 업체 하나의 장부 한 장이다. 근거로 창·계산 판·산출 시각·회차 요약 build·학습 값 build를 싣는다(AGENTS 7). `counts`의 셋을 더하면
 * `rows`다.
 */
export const operatorFirmLedgerV1ResponseSchema = z.strictObject({
  asOf: instantTextSchema,
  calculationVersion: z.string().min(1).max(32),
  window: z.strictObject({ fromMonth: kstMonthTextSchema, throughMonth: kstMonthTextSchema }),
  basis: z.strictObject({
    roundSummaryBuildId: positiveBigintTextSchema.nullable(),
    /** 학습 값을 하나라도 읽었으면 그 build다. 학습 값이 없는 업체면 null이다. */
    learnedValueBuild: z.strictObject({ buildId: positiveBigintTextSchema, computedAt: instantTextSchema }).nullable(),
  }),
  firm: supplierFirmSchema,
  counts: z.strictObject({
    rows: nonNegativeCountSchema,
    awarded: nonNegativeCountSchema,
    failed: nonNegativeCountSchema,
    undetermined: nonNegativeCountSchema,
  }),
  rows: z.array(operatorFirmLedgerRowSchema).max(maxAuctionLedgerRows),
}).meta({ id: "OperatorFirmLedgerV1Response" });

export type OperatorFirmLedgerV1Response = z.output<typeof operatorFirmLedgerV1ResponseSchema>;
export type OperatorFirmLedgerRowWire = z.output<typeof operatorFirmLedgerRowSchema>;

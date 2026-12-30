/**
 * @module 책임: 개찰 전 넣은 공고(`listMyEnteredAuctions`)의 공개 응답 — 고른 사업장들이 넣은 것을 확인한 공고, 넣은 사업장, 확인한 시각 — 을
 * 소유한다(#1334).
 * 넣은 금액은 물은 화면에만 싣는다(#1546).
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { moneyWireSchema } from "../../../values/money";
import { baseRelativeBidRateWireSchema } from "../../../values/rate";
import { maxRegisteredBusinesses } from "./business.resource";

/** 싣는 공고 수의 상한이다. 사업장을 많이 고르면 개찰 전 공고가 이보다 많을 수 있다. 넘으면 최근에 확인한 것부터 이만큼 싣고 `truncated`가 참이다. */
export const maxEnteredAuctions = 1_000;

/**
 * 사업장 하나가 넣은 금액이다. 금액을 고쳐 다시 넣었으면 가장 나중에 확인한 금액이다(홈·결과 장부와 같은 규칙). `rate`는 그 금액을 공고 최신 개정본의
 * 기초금액으로 나눈 %이고, 기초금액을 모르면 null이다. 금액은 관측 그대로라 %에서 다시 셈하지 않는다.
 */
export const enteredAuctionAmountSchema = z.strictObject({
  businessId: positiveBigintTextSchema,
  amount: moneyWireSchema,
  rate: baseRelativeBidRateWireSchema.nullable(),
}).meta({ id: "EnteredAuctionAmount" });

/**
 * 개찰 예정 시각이 지나지 않은 공고 가운데 **넣은 것을 확인한** 공고다. 최근에 확인한 순(같으면 공고 id 내림차순)이다. 개찰 예정 시각을 관측하지
 * 못한 공고도 싣는다. 공고 목록의 행에 붙이는 표시이지 건수가 아니다 — 취소된 공고를 따로 빼지 않는다.
 *
 * - **목록에 없는 공고는 `모름`이지 `넣지 않음`이 아니다**(AGENTS 3). 넣은 사실은 사용자의 확장이 eaT 공고 상세를 읽을 때만 남으므로, 확장 없이 넣었거나
 *   넣은 뒤 그 공고를 다시 열지 않았으면 여기 없다. 마지막으로 확인한 지 45일이 지난 공고와, `truncated`가 참일 때 상한에 걸려 빠진 공고도 없다. 확장이
 *   한 번도 읽지 않은 사업장은 `getMyReadiness`가 말한다.
 * - `businessIds`는 넣은 것을 확인한 사업장이고 등록 순서다. 고른 사업장 가운데 여기 없는 곳도 `모름`이다.
 * - `observedAt`은 그 공고에서 넣은 금액을 마지막으로 확인한 시각이다. 투찰한 시각이 아니다. 그 뒤에 금액 칸이 빈 것을 읽었어도 공고는 남는다 —
 *   홈·결과 장부처럼 금액을 한 번이라도 확인했으면 넣은 것으로 본다.
 * - `amounts`는 `include=amounts`를 보낸 화면에만 있고, 줄마다 `businessIds`와 같은 사업장을 같은 순서로 담는다.
 * - 요청 계정이 남긴 확인만 쓴다. 다른 계정이 넣은 공고는 있는지조차 싣지 않는다. 내 기록이라 이용권과 상관없이 같다.
 */
export const myEnteredAuctionsV1ResponseSchema = z.strictObject({
  auctions: z.array(z.strictObject({
    auctionId: positiveBigintTextSchema,
    businessIds: z.array(positiveBigintTextSchema).min(1).max(maxRegisteredBusinesses),
    observedAt: instantTextSchema,
    amounts: z.array(enteredAuctionAmountSchema).min(1).max(maxRegisteredBusinesses).optional(),
  })).max(maxEnteredAuctions),
  truncated: z.boolean(),
  meta: z.strictObject({ asOf: instantTextSchema }),
}).meta({ id: "MyEnteredAuctionsV1Response" });

export type EnteredAuctionAmountWire = z.output<typeof enteredAuctionAmountSchema>;
export type MyEnteredAuctionsV1Response = z.output<typeof myEnteredAuctionsV1ResponseSchema>;

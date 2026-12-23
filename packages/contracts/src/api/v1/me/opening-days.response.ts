/**
 * @module 책임: 개찰 하루에 내 사업장이 넣은 값·결과·다시 계산한 eatbid 값(`getMyOpeningDay`)의 공개 응답과 그 근거를 소유한다(ADR 0134 결정 3).
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { moneyWireSchema } from "../../../values/money";
import { myAuctionLedgerResultSchema } from "./auction-ledger-mine.response";
import { auctionLedgerOwnBidSchema, auctionLedgerReplaySchema } from "./auction-ledger.response";

/** 하루에 실을 수 있는 (사업장, 공고) 줄 수다. 넘으면 잘라 성공시키지 않고 500으로 드러낸다. */
export const maxMyOpeningDayRows = 5_000;

/**
 * 내 사업장 하나가 넣은 공고 하나다. `own`·`result`·`replay`는 결과 화면 장부(`include=replay`)와 같은 schema이고 같은 셈이다 — 같은 공고가 두
 * 화면에서 다른 값으로 보이지 않게 한다(ADR 0128 결정 3).
 *
 * `submittedAmount`는 명단에 적힌 금액이다. `own.value.amount`는 투찰률에서 환산해 몇 원 다를 수 있으므로, 하루 그림에서 내 점을 찾을 때는 이
 * 값을 쓴다. 한 사업장이 같은 공고에 여러 줄을 냈으면 가장 낮은 줄이다.
 */
export const myOpeningDayRowSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  businessId: positiveBigintTextSchema,
  submittedAmount: moneyWireSchema.nullable(),
  own: auctionLedgerOwnBidSchema,
  result: myAuctionLedgerResultSchema,
  replay: auctionLedgerReplaySchema,
}).meta({ id: "MyOpeningDayRow" });
export type MyOpeningDayRowWire = z.infer<typeof myOpeningDayRowSchema>;

/**
 * 그날 내 사업장이 넣은 공고만 싣는다. 명단이 공개되지 않은 공고(개찰 예정 + 20분 전)는 줄이 없다. eatbid 값은 내가 넣은 공고의 지난 값이고
 * 앞으로 넣을 값은 이 응답에 없다. 줄은 개찰 예정 시각 순이고, 같은 공고의 사업장 순서에는 뜻이 없다.
 *
 * `result`와 `own.won`은 결과 화면 장부와 같은 규칙이다. 원천 낙찰 판정이 아직 없는 공고에서 장부는 하한 위 최저가로 내 낙찰을 말하지만
 * `getOpeningDay`의 상태는 `unknown`이고, 원천이 유찰이라 적었으면 `failed`다. 그림의 낙찰은 `getOpeningDay`를 따른다(ADR 0134 결정 3).
 *
 * 근거(AGENTS 7): 산출 시각, 장부 계산 판, 회차 요약 활성 build, 값을 읽은 재생 성적 build. `replayBuild`가 null이면 성적 build가 없거나 다시
 * 계산할 공고(하한 90%)가 없어 성적을 읽지 않았다는 뜻이다.
 */
export const myOpeningDayV1ResponseSchema = z.strictObject({
  asOf: instantTextSchema,
  calculationVersion: z.string().min(1).max(32),
  day: kstDateTextSchema,
  basis: z.strictObject({
    roundSummaryBuildId: positiveBigintTextSchema.nullable(),
    replayBuild: z.strictObject({ buildId: positiveBigintTextSchema, computedAt: instantTextSchema }).nullable(),
  }),
  rows: z.array(myOpeningDayRowSchema).max(maxMyOpeningDayRows),
}).meta({ id: "MyOpeningDayV1Response" });
export type MyOpeningDayV1Response = z.infer<typeof myOpeningDayV1ResponseSchema>;

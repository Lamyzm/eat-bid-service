/**
 * @module 책임: 개찰 하루에 내 사업장이 넣은 값·결과·다시 계산한 eatbid 값(`getMyOpeningDay`)과 내가 넣은 개찰일 목록(`listMyOpeningDays`)의 공개
 * 응답과 그 근거를 소유한다(ADR 0134 결정 3).
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { codeReferenceSchema } from "../../../values/code-reference";
import { moneyWireSchema } from "../../../values/money";
import { openingDayListSpanDays, openingDayRegionCountSchema } from "../opening-days/list-opening-days.response";
import { maxOpeningDaySidos } from "../opening-days/opening-day.resource";
import { myAuctionLedgerResultSchema } from "./auction-ledger-mine.response";
import { auctionLedgerOwnBidSchema, auctionLedgerReplaySchema } from "./auction-ledger.response";

/** 하루에 실을 수 있는 (사업장, 공고) 줄 수다. 넘으면 잘라 성공시키지 않고 500으로 드러낸다. */
export const maxMyOpeningDayRows = 5_000;

/**
 * 내 사업장 하나가 넣은 공고 하나다. `own`·`result`·`replay`는 결과 화면 장부(`include=replay`)와 같은 schema이고 같은 셈이다 — 같은 공고가 두
 * 화면에서 다른 값으로 보이지 않게 한다(ADR 0128 결정 3).
 *
 * - 하한미달(`own.belowFloor`, `result`의 `below-floor`)만 장부와 다르게 정한다. 하루 그림의 점, 명단의 `belowFloor`와 같이 넣은 금액을 하한 금액과
 *   견준다(PDR-0040 결정 12). 장부는 셋째 자리 투찰률끼리 견주어, 하한에 딱 붙은 값에서 답이 다를 수 있다. 금액을 관측하지 못한 줄은 장부의 답이다.
 * - `submittedAmount`·`awardedAmount`: 명단에 적힌 내 금액과 낙찰 줄의 금액이다. 둘의 %가 셋째 자리까지 같을 때 화면이 원 차이를 쓴다.
 *   `own.value.amount`는 명단에 금액이 없는 줄에서 투찰률로 환산한 금액이라, 관측한 금액인지 이 칸으로만 알 수 있다. 관측하지 못했거나 낙찰이
 *   없으면 null이다. 한 사업장이 같은 공고에 여러 줄을 냈으면 가장 낮은 줄이다.
 * - `rank`: eaT가 매긴 원천 순위다. 원천이 비웠으면 null이다.
 * - `representative`: 그 공고에 넣은 내 사업장이 여럿일 때 대표인가다. 낙찰받은 곳 → 하한 위에서 가장 낮은 값 → 하한미달 가운데 가장 높은 값
 *   순서이고 결과 화면과 같은 규칙이다(PDR-0038 결정 9). 하한 위인지는 위의 금액 판정을 쓴다. 공고마다 많아야 하나이고, 값을 옮길 수 있는 줄이 없으면 하나도 없다. 화면에서
 *   사업장 하나만 골랐으면 그 사업장의 줄을 쓴다.
 */
export const myOpeningDayRowSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  businessId: positiveBigintTextSchema,
  representative: z.boolean(),
  submittedAmount: moneyWireSchema.nullable(),
  awardedAmount: moneyWireSchema.nullable(),
  rank: nonNegativeCountSchema.nullable(),
  own: auctionLedgerOwnBidSchema,
  result: myAuctionLedgerResultSchema,
  replay: auctionLedgerReplaySchema,
}).meta({ id: "MyOpeningDayRow" });
export type MyOpeningDayRowWire = z.infer<typeof myOpeningDayRowSchema>;

/**
 * 그날 내 사업장이 넣은 공고만 싣는다. 명단이 공개되지 않은 공고(개찰 예정 + 20분 전)는 줄이 없다. eatbid 값은 내가 넣은 공고의 지난 값이고
 * 앞으로 넣을 값은 이 응답에 없다. 줄은 개찰 예정 시각 순이고, 같은 공고의 사업장 순서에는 뜻이 없다.
 *
 * 낙찰(`own.won`, `result`의 `won`)은 결과 화면 장부와 같은 규칙이다. 원천 낙찰 판정이 아직 없는 공고에서 장부는 하한 위 최저가로 내 낙찰을 말하지만
 * `getOpeningDay`의 상태는 `unknown`이고, 원천이 유찰이라 적었으면 `failed`다. 그림의 낙찰은 `getOpeningDay`를 따른다(ADR 0134 결정 3).
 *
 * 근거(AGENTS 7): 산출 시각, 계산 판, 회차 요약 활성 build, 값을 읽은 재생 성적 build. 계산 판은 하한미달 판정이 장부와 달라 장부의 판과 다른 이름이다.
 * `replayBuild`가 null이면 성적 build가 없거나 다시 계산할 공고(하한 90%)가 없어 성적을 읽지 않았다는 뜻이다.
 */
export const myOpeningDayV1ResponseSchema = z.strictObject({
  asOf: instantTextSchema,
  calculationVersion: z.string().min(1).max(64),
  day: kstDateTextSchema,
  basis: z.strictObject({
    roundSummaryBuildId: positiveBigintTextSchema.nullable(),
    replayBuild: z.strictObject({ buildId: positiveBigintTextSchema, computedAt: instantTextSchema }).nullable(),
  }),
  rows: z.array(myOpeningDayRowSchema).max(maxMyOpeningDayRows),
}).meta({ id: "MyOpeningDayV1Response" });
export type MyOpeningDayV1Response = z.infer<typeof myOpeningDayV1ResponseSchema>;

/**
 * 최근 366일 가운데 내 사업장이 넣은 공고가 있는 날의 목록이다. 달력과 화살표를 `내 공고`로 좁힐 때와 내 시도를 고를 때 쓴다. 날과 시도의 규칙은
 * `listOpeningDays`와 같고, 세는 것은 사업장 줄이 아니라 **공고**다 — 사업장 셋이 넣은 공고도 1건이다. 명단이 공개되지 않은 공고(개찰 예정 + 20분
 * 전)는 넣었는지 말하지 않으므로 세지 않는다.
 */
export const myOpeningDaysV1ResponseSchema = z.strictObject({
  asOf: instantTextSchema,
  calculationVersion: z.string().min(1).max(32),
  basis: z.strictObject({ roundSummaryBuildId: positiveBigintTextSchema.nullable() }),
  from: kstDateTextSchema,
  to: kstDateTextSchema,
  days: z.array(z.strictObject({
    day: kstDateTextSchema,
    total: nonNegativeCountSchema,
    bySido: z.array(openingDayRegionCountSchema).max(maxOpeningDaySidos),
  })).max(openingDayListSpanDays),
  regions: z.array(codeReferenceSchema).max(maxOpeningDaySidos),
}).meta({ id: "MyOpeningDaysV1Response" });
export type MyOpeningDaysV1Response = z.infer<typeof myOpeningDaysV1ResponseSchema>;

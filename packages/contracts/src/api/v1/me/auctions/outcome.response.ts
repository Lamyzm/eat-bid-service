/**
 * @module 책임: 개찰된 공고 하나에서 계정의 사업장마다 결과(내 값·결과 말·개찰 순위·낙찰과 차이·그때 eatbid 값)를 싣는 응답
 * (`getMyAuctionOutcome`)을 소유한다.
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../../atoms/count";
import { positiveBigintTextSchema } from "../../../../atoms/identifier";
import { instantTextSchema } from "../../../../atoms/instant";
import { percentagePointDifferenceWireSchema } from "../../../../values/rate";
import { bidBoardNationalReasonSchema, learnedPositionSchema } from "../bid-board.response";
import {
  auctionLedgerBeforePassSchema,
  auctionLedgerEatbidSchema,
  auctionLedgerOutcomeSchema,
  auctionLedgerValueSchema,
} from "../auction-ledger.response";
import { MY_AUCTION_LEDGER_RESULTS } from "../auction-ledger-mine.response";
import { maxRegisteredBusinesses } from "../business.resource";

/**
 * 사업장 하나의 결과 말이다. 결과 화면 장부의 여섯 말에 `not-bid`(명단을 관측했고 이 사업장 줄도 확장 관측도 없음, 화면 `안 넣음`)를
 * 더했다. 장부는 넣은 공고만 줄로 싣지만 공고 상세는 계정의 사업장 전부를 한 칸씩 그려야 해서다. 명단을 관측하지 못했으면 넣었는지
 * 모르므로 `not-bid`가 아니라 `roster-pending`이다(AGENTS 3).
 */
export const myAuctionOutcomeResultSchema = z.enum([...MY_AUCTION_LEDGER_RESULTS, "not-bid"]).meta({ id: "MyAuctionOutcomeResult" });

/**
 * 사업장 한 칸이다. 값·말은 결과 화면 장부와 같은 사실·같은 규칙에서 온다 — 같은 공고가 두 화면에서 다른 말이 되지 않게(#307).
 *
 * - `bid`: 이 사업장이 넣은 가장 낮은 값(기초금액 대비 %와 원)이다. 넣지 않았거나 예정가격을 몰라 %로 옮길 수 없으면 null이다.
 * - `rank`: eaT가 매긴 개찰 순위 중 이 업체의 가장 앞 순위다. 원천이 순위를 주지 않았으면 null이다. `of`는 명단 줄 수다.
 * - `gapPp`: 내 값 − 낙찰 값(%p)이다. 둘 중 하나라도 없으면 null이다.
 * - `shownValue`: 이 사업장이 마감 전에 마지막으로 본 eatbid 값이다. 넣었는지와 상관없이 싣는다. 고르는 순서는 개찰 전 칸의 `served-before-close`와
 *   같고(번호로 받은 값, 없으면 화면 장부의 값), 나중에 계산한 값(`at-close`)은 싣지 않는다. 본 적이 없으면 `not-computed`, 개찰 달에 이용권이
 *   없었으면 `outside-pass`다. `modelVersion`은 그 값을 낸 모형이나 규칙의 판이다. 결과 화면 장부의 `eatbid`(그 공고를 지금 방식으로 다시 계산한 값)와는
 *   다른 사실이다. `sameAsShown`은 넣은 원 금액이 그 값의 원 금액과 같은지이고, 둘 중 하나라도 없으면 null이다.
 * - `beforePass`: `include=before-pass`로 부를 때만 싣는다. 개찰 달에 이용권이 없던 줄의 이용권 전 값(장부의 같은 칸)이고, 이용권 안이거나
 *   미리 낸 값이 없으면 null이다. `sameAsShown`은 받은 값끼리만 견주므로 이 값과는 견주지 않는다.
 */
export const myAuctionOutcomeRowSchema = z.strictObject({
  businessId: positiveBigintTextSchema,
  result: myAuctionOutcomeResultSchema,
  bid: auctionLedgerValueSchema.nullable(),
  rank: z.strictObject({ rank: nonNegativeCountSchema, of: nonNegativeCountSchema }).nullable(),
  gapPp: percentagePointDifferenceWireSchema.nullable(),
  shownValue: auctionLedgerEatbidSchema,
  sameAsShown: z.boolean().nullable(),
  beforePass: auctionLedgerBeforePassSchema.nullable().optional(),
}).meta({ id: "MyAuctionOutcomeRow" });

/**
 * 개찰 전 칸의 eatbid 값이다(`include=before-opening`, #1245 D2). 값이면 방식(`modelId`: 학습 K2·구간 V6·업체 맞춤 B0·전국 규칙)과 자리, 전국 규칙이면
 * 물러선 까닭(모르면 null), 그리고 값이 어디서 왔는지(`basis`)를 싣는다.
 *
 * - `live`: 마감 전이라 넣을 공고와 같은 값 고르기로 지금 고른 값이다. 화면 장부에 남는다.
 * - `served-before-close`: 마감 뒤라 다시 고르지 않고, 화면 장부에 마감 전 이 계정에 보인 마지막 값을 낸다. 공고를 열 때 배정해 기록한 값(ADR 0142)이
 *   있으면 그 값이 먼저다. 업체 줄이 있으면 그 값이고, 계정의 전국 규칙 줄은 그 사업장이 자기 값을 받을 수 없을 때(업체 없음, 마감 시각 기준으로도
 *   전국 규칙)만 쓴다. 물러선 까닭은 마감 시각 기준으로 고른 결과에서 붙이고 모르면 null이다.
 * - `at-close`: 장부에 그 사업장의 값이 없어 마감 시각 기준(그 달의 학습 값·마감 전 마지막 참여 수 관측)으로 고른 값이다. 그때 보인 값이 아니라
 *   장부에 남기지 않는다.
 *
 * 값이 없는 까닭은 넣을 공고 값 칸과 같은 넷이다(`floor-rate-excluded`는 하한 88% 공고, `no-pass`는 계정 이용권 없음, `not-computed`는 재료가 없음,
 * `not-offered`는 참여 수가 규칙 아래). 전국 규칙 값은 화면의 `eatbid 추천`·방식별 낙찰 건수에 섞지 않는다(화면 규칙).
 */
export const myAuctionBeforeOpeningEatbidSchema = z.discriminatedUnion("state", [
  z.strictObject({
    state: z.literal("value"),
    modelId: z.enum(["k2", "v6", "b0", "national"]),
    position: learnedPositionSchema,
    nationalReason: bidBoardNationalReasonSchema.nullable(),
    basis: z.enum(["live", "served-before-close", "at-close"]),
  }),
  z.strictObject({ state: z.literal("floor-rate-excluded") }),
  z.strictObject({ state: z.literal("no-pass") }),
  z.strictObject({ state: z.literal("not-computed") }),
  z.strictObject({ state: z.literal("not-offered") }),
]).meta({ id: "MyAuctionBeforeOpeningEatbid" });

/**
 * 개찰 전 칸의 사업장 한 줄이다(등록 순). `bid`는 확장이 이 사업장의 eaT 화면에서 본 마지막 넣은 금액(기초금액 대비 %와 원)이고 본 적 없으면 null이다.
 * 명단이 나오기 전이라 넣었는지는 이 관측으로만 말한다.
 */
export const myAuctionBeforeOpeningRowSchema = z.strictObject({
  businessId: positiveBigintTextSchema,
  bid: auctionLedgerValueSchema.nullable(),
  eatbid: myAuctionBeforeOpeningEatbidSchema,
}).meta({ id: "MyAuctionBeforeOpeningRow" });

/** 개찰 전 칸이다. `include=before-opening`을 보냈을 때만 싣는다 — 보내지 않은 옛 화면의 응답은 옛 모양 그대로다. */
export const myAuctionBeforeOpeningSchema = z.strictObject({
  rows: z.array(myAuctionBeforeOpeningRowSchema).max(maxRegisteredBusinesses),
  calculationVersion: z.string().min(1).max(32),
}).meta({ id: "MyAuctionBeforeOpening" });

/**
 * 공고 하나의 내 결과다. 셋으로 가른다.
 *
 * - `not-opened`: 아직 개찰 시각 전이거나 개찰 시각을 관측하지 못했다.
 * - `roster-pending`: 개찰했지만 명단을 아직 받지 못했다. eaT는 보통 개찰 20분쯤 뒤에 명단을 공개하므로(실측 21~24분) **개찰 + 20분
 *   전에는 받아 둔 사실이 있어도 결과를 싣지 않는다**(12-14 결정 9) — 같은 화면이 몇 분 사이 결과를 보였다 숨겼다 하지 않게 한다.
 *   `rosterExpectedAt`은 그 경계다. 명단을 받기 전에는 사업장마다 넣었는지도 모른다.
 * - `opened`: 명단을 관측한 회차다. 결과(`outcome`)·이 공고 하한·명단 줄 수와 사업장마다 한 칸(등록 순)이다.
 *
 * 다른 계정의 사업장·고객 배정은 싣지 않는다 — 칸은 이 계정의 등록 사업장뿐이다.
 *
 * `include=before-opening`이면 `not-opened`·`roster-pending`에 개찰 전 칸(`beforeOpening`)을 싣고, `not-opened`에는 명단 공개 경계(`rosterExpectedAt`,
 * 개찰 시각을 모르면 null)를 더한다. 화면 말은 `보통 HH:MM 이후`다. 개찰 + 20분 전에 결과를 숨기는 규칙은 그대로다.
 */
export const myAuctionOutcomeV1ResponseSchema = z.discriminatedUnion("state", [
  z.strictObject({
    state: z.literal("not-opened"),
    asOf: instantTextSchema,
    rosterExpectedAt: instantTextSchema.nullable().optional(),
    beforeOpening: myAuctionBeforeOpeningSchema.optional(),
  }),
  z.strictObject({
    state: z.literal("roster-pending"),
    asOf: instantTextSchema,
    openedAt: instantTextSchema,
    rosterExpectedAt: instantTextSchema,
    businessIds: z.array(positiveBigintTextSchema).max(maxRegisteredBusinesses),
    beforeOpening: myAuctionBeforeOpeningSchema.optional(),
  }),
  z.strictObject({
    state: z.literal("opened"),
    asOf: instantTextSchema,
    openedAt: instantTextSchema,
    outcome: auctionLedgerOutcomeSchema,
    floor: auctionLedgerValueSchema.nullable(),
    bidderCount: nonNegativeCountSchema,
    rows: z.array(myAuctionOutcomeRowSchema).max(maxRegisteredBusinesses),
    meta: z.strictObject({
      calculationVersion: z.string().min(1).max(32),
      roundSummaryBuildId: positiveBigintTextSchema,
      /** 이용권 전 값(`beforePass`)을 읽은 학습 맞춤 값 활성 build다. 그 값을 묻지 않았거나 물을 사업장이 없었으면 null이다. */
      learnedValueBuild: z.strictObject({ buildId: positiveBigintTextSchema, computedAt: instantTextSchema }).nullable(),
    }),
  }),
]).meta({ id: "MyAuctionOutcomeV1Response" });

export type MyAuctionOutcomeResult = z.infer<typeof myAuctionOutcomeResultSchema>;
export type MyAuctionBeforeOpeningWire = z.output<typeof myAuctionBeforeOpeningSchema>;
export type MyAuctionOutcomeRowWire = z.output<typeof myAuctionOutcomeRowSchema>;
export type MyAuctionOutcomeV1Response = z.output<typeof myAuctionOutcomeV1ResponseSchema>;

/**
 * @module 책임: 개찰된 공고 하나에서 계정의 사업장마다 결과(내 값·결과 말·개찰 순위·낙찰과 차이·그때 eatbid 값)를 싣는 응답
 * (`getMyAuctionOutcome`)을 소유한다.
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../../atoms/count";
import { positiveBigintTextSchema } from "../../../../atoms/identifier";
import { instantTextSchema } from "../../../../atoms/instant";
import { percentagePointDifferenceWireSchema } from "../../../../values/rate";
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
 * - `shownValue`: 그 공고의 개찰 달에 이 사업장이 받은 eatbid 값(장부의 eatbid 칸)이다. `sameAsShown`은 넣은 원 금액이 그 값의 원 금액과
 *   같은지이고, 둘 중 하나라도 없으면 null이다.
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
 * 공고 하나의 내 결과다. 셋으로 가른다.
 *
 * - `not-opened`: 아직 개찰 시각 전이거나 개찰 시각을 관측하지 못했다.
 * - `roster-pending`: 개찰했지만 명단을 아직 받지 못했다. eaT는 보통 개찰 20분쯤 뒤에 명단을 공개하므로(실측 21~24분) **개찰 + 20분
 *   전에는 받아 둔 사실이 있어도 결과를 싣지 않는다**(12-14 결정 9) — 같은 화면이 몇 분 사이 결과를 보였다 숨겼다 하지 않게 한다.
 *   `rosterExpectedAt`은 그 경계다. 명단을 받기 전에는 사업장마다 넣었는지도 모른다.
 * - `opened`: 명단을 관측한 회차다. 결과(`outcome`)·이 공고 하한·명단 줄 수와 사업장마다 한 칸(등록 순)이다.
 *
 * 다른 계정의 사업장·고객 배정은 싣지 않는다 — 칸은 이 계정의 등록 사업장뿐이다.
 */
export const myAuctionOutcomeV1ResponseSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("not-opened"), asOf: instantTextSchema }),
  z.strictObject({
    state: z.literal("roster-pending"),
    asOf: instantTextSchema,
    openedAt: instantTextSchema,
    rosterExpectedAt: instantTextSchema,
    businessIds: z.array(positiveBigintTextSchema).max(maxRegisteredBusinesses),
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
      /** 학습 맞춤 값 활성 build다. 값을 물은 사업장이 없었거나 아직 계산한 적이 없으면 null이다. */
      learnedValueBuild: z.strictObject({ buildId: positiveBigintTextSchema, computedAt: instantTextSchema }).nullable(),
    }),
  }),
]).meta({ id: "MyAuctionOutcomeV1Response" });

export type MyAuctionOutcomeResult = z.infer<typeof myAuctionOutcomeResultSchema>;
export type MyAuctionOutcomeRowWire = z.output<typeof myAuctionOutcomeRowSchema>;
export type MyAuctionOutcomeV1Response = z.output<typeof myAuctionOutcomeV1ResponseSchema>;

/**
 * @module 책임: 공고 상세의 `공고 비교`·`이 학교 최다 낙찰` 펼침과 하루 개찰 그림의 넣은 순서가 쓰는 여러 공고의 명단(`listAuctionRosters`) 공개
 * 응답 — 공고마다 명단 줄의 업체·넣은 금액·기초금액 대비 %·원천 등수·넣은 시각 — 을 소유한다(#1245, #1293).
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { martBuildLineageSchema } from "../../../values/mart-lineage";
import { moneyWireSchema } from "../../../values/money";
import { baseRelativeBidRateWireSchema } from "../../../values/rate";

/**
 * 한 번에 물을 공고 수다. 공고 비교 2~5건, 최다 낙찰의 최근 12건, 하루 그림에서 점을 넣은 순서로 펼치는 날(줄 너비 40px 이상, 가장 넓은 창에서
 * 46건쯤)의 공고 전부를 한 번에 읽는다(ADR 0134 결정 3).
 */
export const maxAuctionRosterIds = 48;

/** 공고 하나의 명단 줄 상한이다. 원천 명단 계약과 같다. */
export const maxAuctionRosterBundleRows = 2_048;

/**
 * 명단 한 줄이다. 값은 기초금액 대비 %다(장부 `AuctionLedgerValue`·학교 회차 점과 같은 셈). 예정가격을 몰라 옮길 수 없으면 `rate`가
 * null이다. `amount`는 업체가 넣은 금액(eaT `EFT_ALL_AMT`)이고 관측하지 못했으면 null이다 — 원천 계산 금액은 자리표시자가 있어 싣지 않는다(ADR 0041).
 * `belowFloor`는 이 공고의 하한에 못 미쳤는가다. `include=below-floor`일 때만 있고, 하한율이나 투찰률을 모르면 null이다. `rate`와 하한의 %를 견주면
 * 소수 넷째 자리에서 같아져 몇 원 모자란 투찰을 하한 이상으로 읽는다(#1604). `rank`는 eaT가 매긴 원천 순위다. 하한 위 최저로 정하는 낙찰 순위와 다를 수 있다.
 */
export const auctionRosterBundleRowSchema = z.strictObject({
  supplierPartyId: positiveBigintTextSchema,
  name: z.string().min(1).max(512).nullable(),
  amount: moneyWireSchema.nullable(),
  rate: baseRelativeBidRateWireSchema.nullable(),
  belowFloor: z.boolean().nullable().optional(),
  rank: nonNegativeCountSchema.nullable(),
  submittedAt: instantTextSchema.nullable(),
}).meta({ id: "AuctionRosterBundleRow" });

/**
 * 공고 하나의 명단이다.
 * - `observed`: 명단을 관측했다. 줄은 원천 명단 순서다.
 * - `pending`: 개찰 + 20분이 안 지났거나 명단을 아직 관측하지 못했다. 결과 화면과 같은 규칙으로 줄을 싣지 않는다(12-14 결정 9).
 * - `not-found`: 회차 요약에 없는 공고다(없는 id, 아직 요약에 들지 않은 공고, 격리된 회차).
 */
export const auctionRosterBundleSchema = z.discriminatedUnion("state", [
  z.strictObject({
    auctionId: positiveBigintTextSchema,
    state: z.literal("observed"),
    rows: z.array(auctionRosterBundleRowSchema).max(maxAuctionRosterBundleRows),
  }),
  z.strictObject({ auctionId: positiveBigintTextSchema, state: z.literal("pending") }),
  z.strictObject({ auctionId: positiveBigintTextSchema, state: z.literal("not-found") }),
]).meta({ id: "AuctionRosterBundle" });

/**
 * 물은 공고들의 명단이다. 물은 순서대로 싣고 겹친 id는 한 번이다. 공개 사실이라 이용권과 상관없다(eaT가 공개한 명단, #1245 결정). 근거(AGENTS 7):
 * 산출 시각, 공고의 회차(개정본)를 고른 회차 요약 build 계보.
 */
export const auctionRostersV1ResponseSchema = z.strictObject({
  rosters: z.array(auctionRosterBundleSchema).max(maxAuctionRosterIds),
  meta: z.strictObject({
    asOf: instantTextSchema,
    roundSummaryBuild: martBuildLineageSchema,
  }),
}).meta({ id: "AuctionRostersV1Response" });

export type AuctionRosterBundleRowWire = z.output<typeof auctionRosterBundleRowSchema>;
export type AuctionRosterBundleWire = z.output<typeof auctionRosterBundleSchema>;
export type AuctionRostersV1Response = z.output<typeof auctionRostersV1ResponseSchema>;

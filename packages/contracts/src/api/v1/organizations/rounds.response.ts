/**
 * @module 책임: 공고 상세 `이 학교 지난 낙찰`(`listOrganizationRounds`)의 공개 응답 — 학교의 지난 회차마다 품목·하한·결과·낙찰 업체·참여 수,
 * 앞서 고른 회차의 명단 점(업체 id와 기초금액 대비 %), 품목별 건수와 근거 — 을 소유한다(#1245).
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { auctionItemAtomSchema, AUCTION_ITEM_ATOMS } from "../../../values/auction-item";
import { collectedResultsSchema, martBuildLineageSchema } from "../../../values/mart-lineage";
import { moneyWireSchema } from "../../../values/money";
import { baseRelativeBidRateWireSchema, bidRateWireSchema } from "../../../values/rate";
import { auctionLedgerOutcomeSchema, auctionLedgerValueSchema } from "../me/auction-ledger.response";

/** 한 응답의 회차 상한이다. 큰 학교도 24달에 수십 건이다. 넘으면 개찰 늦은 순(`around`를 보냈으면 그 시각에 가까운 순)으로 자르고 `meta.sampleCount`가 전체 수다. */
export const maxOrganizationRounds = 200;

/** 명단 점을 싣는 회차 수의 상한이다. 공고 상세 첫 화면이 같은 품목 최근 12건의 점을 그린다. */
export const maxOrganizationRoundPoints = 12;

/** 명단 한 줄의 상한이다. 원천 명단 계약과 같다. */
export const maxOrganizationRoundPointRows = 2_048;

/**
 * 명단 한 줄의 점이다. 업체 id와 그 투찰을 기초금액 대비 %로 옮긴 값이다(장부 `own`·명단과 같은 셈). 이름·금액·제출
 * 시각은 싣지 않는다 — 첫 화면은 점만 그리고, 명단 전체는 펼칠 때 `listAuctionRosters`로 읽는다. `belowFloor`는 `include=below-floor`일 때만 있고
 * 명단 묶음의 같은 칸과 같은 판정이다.
 */
export const organizationRoundPointSchema = z.strictObject({
  supplierPartyId: positiveBigintTextSchema,
  rate: baseRelativeBidRateWireSchema,
  belowFloor: z.boolean().nullable().optional(),
}).meta({ id: "OrganizationRoundPoint" });

/**
 * 학교의 지난 회차 하나다. 결과·하한·낙찰 업체는 결과 화면 장부와 같은 회차 사실·같은 판정이다(`ledgerRoundsCte`) — 같은 공고가 두 화면에서 다른
 * 결과가 되지 않는다.
 *
 * - `items`: 그 공고의 품목 원자(어휘 순). 원자가 없으면 빈 배열이고 "품목 모름"이다.
 * - `floor`: 하한율을 기초금액 대비 %·원으로 옮긴 값이다. 하한율이나 예정가격을 모르면 null이다.
 * - `winner`: 결과가 낙찰일 때의 낙찰 업체(관측된 낙찰 결정, 없으면 하한 위 최저). 이름은 그 업체의 가장 최근 명단 라벨이라 표시용이다(장부의 낙찰
 *   업체와 같은 식). 낙찰 값은 `outcome.winning`이다.
 * - `bidderCount`: 명단 줄 수다. 명단을 관측하지 못했으면 0이고 `outcome`이 `undetermined`다.
 * - `points`: `include=points`일 때 최근(`around`를 보냈으면 그 시각에 가까운) `pointsLimit`건에만 싣는다. 예정가격을 몰라 %로 옮길 수 없는 회차는 null이다. 투찰률이 원천
 *   자리표시자인 명단 줄은 빠지므로 점 수가 `bidderCount`보다 적을 수 있고, 한 업체가 여러 번 넣었으면 점도 여럿이다 — 등수와 참여 수를
 *   점 개수로 세지 않는다.
 */
export const organizationRoundSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  openedAt: instantTextSchema,
  displayBidNo: z.string().min(1).max(100).nullable(),
  items: z.array(auctionItemAtomSchema).max(AUCTION_ITEM_ATOMS.length),
  floorRate: bidRateWireSchema.nullable(),
  baseAmount: moneyWireSchema,
  floor: auctionLedgerValueSchema.nullable(),
  outcome: auctionLedgerOutcomeSchema,
  winner: z.strictObject({
    supplierPartyId: positiveBigintTextSchema,
    name: z.string().min(1).max(512).nullable(),
  }).nullable(),
  bidderCount: nonNegativeCountSchema,
  points: z.array(organizationRoundPointSchema).max(maxOrganizationRoundPointRows).nullable().optional(),
}).meta({ id: "OrganizationRound" });

/**
 * 학교의 지난 회차들이다. 개찰 늦은 순이다. 이용권과 상관없다 — eaT가 공개한 명단에서 나온 학교의 사실이다(#1245 결정). 다른 계정의 고객 배정은
 * 싣지 않는다.
 *
 * - 창은 개찰 시각 `[openedFrom, openedBefore)`다. 이번 달에서 끝나고, `around`를 보내면 그 시각이 창의 가운데 오도록 앞으로 옮긴다. `openedBefore`는 요청의 `before`와 "지금 − 20분" 가운데 이른 쪽이다 — eaT가 명단을 공개하기
 *   전(개찰 + 20분 전) 회차의 결과를 싣지 않는 결과 화면 규칙과 같고, 개찰 전 공고 상세가 `before`로 이 공고와 그 뒤 회차를 뺀다.
 * - `facets.items`는 품목 거름을 뺀 품목별 회차 수다(한 회차가 원자 여럿에 셈). `itemUnobserved`는 원자가 없는 회차 수다.
 * - 근거(AGENTS 7): 산출 시각, 창, 회차 요약 build 계보, 조건에 맞는 전체 회차 수(`sampleCount`).
 */
export const organizationRoundsV1ResponseSchema = z.strictObject({
  rounds: z.array(organizationRoundSchema).max(maxOrganizationRounds),
  facets: z.strictObject({
    items: z.array(z.strictObject({ item: auctionItemAtomSchema, count: nonNegativeCountSchema })).length(AUCTION_ITEM_ATOMS.length),
    itemUnobserved: nonNegativeCountSchema,
  }),
  meta: z.strictObject({
    asOf: instantTextSchema,
    window: z.strictObject({ openedFrom: instantTextSchema, openedBefore: instantTextSchema }),
    lineage: martBuildLineageSchema,
    sampleCount: nonNegativeCountSchema,
    /** 회차가 담은 결과 수집의 범위다. `include=collected`를 보낸 요청에만 있고, 활성 build가 없으면 null이다(ADR 0141). */
    collected: collectedResultsSchema.nullable().optional(),
  }),
}).meta({ id: "OrganizationRoundsV1Response" });

export type OrganizationRoundWire = z.output<typeof organizationRoundSchema>;
export type OrganizationRoundsV1Response = z.output<typeof organizationRoundsV1ResponseSchema>;

/**
 * @module 책임: 공고 상세 `지난 낙찰`을 펼친 차트가 읽는 두 응답 — 학교의 처음 회차부터의 낙찰값과 하한(`listOrganizationRoundHistory`), 그 학교에 내 사업장마다
 * 넣은 값(`listMyOrganizationBids`) — 을 소유한다(#1612).
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { collectedResultsSchema, martBuildLineageSchema } from "../../../values/mart-lineage";
import { baseRelativeBidRateWireSchema } from "../../../values/rate";
import { maxRegisteredBusinesses } from "../me/business.resource";

/** 학교 하나, 또는 사업장 하나가 그 학교에 넣은 것으로 한 번에 싣는 회차의 상한이다. 넘으면 최근 회차부터 싣고 `sampleCount`가 전체 수를 말한다. */
export const maxOrganizationHistoryRounds = 3_000;

/**
 * 차트의 회차 하나다. 두 값은 기초금액 대비 %이고 `listOrganizationRounds`의 `outcome.winning.rate`, `floor.rate`와 같은 판정에서 나온다.
 *
 * - `winning`: 낙찰값이다. 유찰이거나, 결과를 정하지 못했거나, 예정가격을 몰라 %로 옮길 수 없으면 null이다. 까닭은 `listOrganizationRounds`가 말한다.
 * - `floor`: 하한이다. 하한율이나 예정가격을 모르면 null이다.
 */
export const organizationHistoryRoundSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  openedAt: instantTextSchema,
  winning: baseRelativeBidRateWireSchema.nullable(),
  floor: baseRelativeBidRateWireSchema.nullable(),
}).meta({ id: "OrganizationHistoryRound" });

/**
 * 처음 회차부터 지금까지를 개찰 늦은 순으로 싣는다. 명단 점, 업체 이름, 품목별 건수는 싣지 않는다 — 그것들은 회차마다 명단을 읽어야 해서 기간이 길어질수록
 * 느려진다. 학교의 공개 사실이라 내 값은 섞지 않는다.
 *
 * `meta.openedBefore`는 "지금 − 20분"이다. 그 뒤에 개찰한 회차는 eaT가 명단을 공개하기 전이라 싣지 않는다.
 */
export const organizationRoundHistoryV1ResponseSchema = z.strictObject({
  rounds: z.array(organizationHistoryRoundSchema).max(maxOrganizationHistoryRounds),
  meta: z.strictObject({
    asOf: instantTextSchema,
    openedBefore: instantTextSchema,
    lineage: martBuildLineageSchema,
    /** 조건에 맞는 전체 회차 수다. `rounds`가 상한에서 잘렸으면 그보다 크다. */
    sampleCount: nonNegativeCountSchema,
    /** 회차가 담은 결과 수집의 범위다. 활성 build가 없으면 null이다(ADR 0140). */
    collected: collectedResultsSchema.nullable(),
  }),
}).meta({ id: "OrganizationRoundHistoryV1Response" });

/**
 * 사업장 하나가 이 학교에 넣은 회차들이다. 개찰 늦은 순이고 공고 id로 `listOrganizationRoundHistory`의 회차에 얹는다. 상한은 사업장마다 세므로, 회차가 상한을 넘는
 * 학교에서는 차트에 없는 공고의 값도 온다. 짝이 없는 값은 건너뛴다.
 *
 * - `rate`: 그 사업장이 낸 투찰 가운데 가장 낮은 것의 기초금액 대비 %다. 장부의 `own.value.rate`와 같은 셈이다. 예정가격을 모르면 null이다.
 * - `linked`가 거짓이면 원본 업체로 이어지지 않아 넣었는지 알 수 없다. 빈 목록을 "안 넣음"으로 읽지 않는다.
 */
export const myOrganizationBusinessBidsSchema = z.strictObject({
  businessId: positiveBigintTextSchema,
  linked: z.boolean(),
  bids: z.array(z.strictObject({
    auctionId: positiveBigintTextSchema,
    rate: baseRelativeBidRateWireSchema.nullable(),
  })).max(maxOrganizationHistoryRounds),
  /** 이 사업장이 넣은 전체 회차 수다. `bids`가 상한에서 잘렸으면 그보다 크다. */
  sampleCount: nonNegativeCountSchema,
}).meta({ id: "MyOrganizationBusinessBids" });

export const myOrganizationBidsV1ResponseSchema = z.strictObject({
  businesses: z.array(myOrganizationBusinessBidsSchema).max(maxRegisteredBusinesses),
  meta: z.strictObject({
    asOf: instantTextSchema,
    openedBefore: instantTextSchema,
    /** 회차 요약 활성 build다. 활성 build가 없으면 null이고 넣은 회차가 비어 있다. */
    roundSummaryBuildId: positiveBigintTextSchema.nullable(),
  }),
}).meta({ id: "MyOrganizationBidsV1Response" });

export type OrganizationHistoryRoundWire = z.output<typeof organizationHistoryRoundSchema>;
export type OrganizationRoundHistoryV1Response = z.output<typeof organizationRoundHistoryV1ResponseSchema>;
export type MyOrganizationBidsV1Response = z.output<typeof myOrganizationBidsV1ResponseSchema>;

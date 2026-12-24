/**
 * @module 책임: 학교 상세 `이 학교에 자주 넣는 업체`(`listOrganizationBidders`)의 공개 응답 — 업체마다 넣은 공고 수·그중 낙찰 수와 근거 — 을 소유한다.
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { auctionItemAtomSchema, AUCTION_ITEM_ATOMS } from "../../../values/auction-item";
import { collectedResultsSchema, martBuildLineageSchema } from "../../../values/mart-lineage";

/** 한 응답에 싣는 업체 수 상한이다. 큰 학교도 한 해 넣는 업체가 수백 곳 안이다. 넘으면 넣은 횟수 순으로 자르고 `bidderCount`가 전체 수다. */
export const maxOrganizationBidders = 1_000;

/**
 * 업체 하나다. 정체성은 `supplierPartyId`뿐이고 이름은 그 업체의 가장 최근 명단 줄 라벨이라 표시용이다(AGENTS 2). 실명이다 — eaT가 공개한
 * 명단 업체를 그대로 보인다(PDR-0032 결정 7). 누가 우리 고객인지·금액·순위는 싣지 않는다.
 *
 * `bidCount`는 이 기관 공고 가운데 이 업체가 명단에 오른 공고 수다(한 공고에 여러 줄을 내도 하나). `wonCount`는 그중 eaT 낙찰 결정이 이
 * 업체인 공고 수다 — 업체 상세와 같은 업체 회차 mart의 판정이다.
 *
 * `include=floor-split`일 때만 셋을 더한다(#1245). 세 수를 더하면 `bidCount`다. 업체 회차 mart의 결과 칸이 하한 위아래를 말하면 그것을 쓰고
 * (`awarded`·`above-floor`·`below-floor`), 낙찰 결정을 관측하지 못한 공고(`not-awarded`·`unknown`)는 같은 줄의 기초금액 대비 대표 투찰과 그날
 * 하한(`bid_base_rate`·`day_floor_bid_rate`)으로 가른다 — 모두가 하한 아래로 넣어 유찰된 공고의 투찰도 하한 미달로 센다.
 * - `aboveFloorCount`: 하한 위(낙찰 포함).
 * - `belowFloorCount`: 하한 아래.
 * - `undeterminedCount`: 하한이나 투찰을 기초금액 대비로 옮길 수 없어 가를 수 없는 공고.
 */
export const organizationBidderSchema = z.strictObject({
  supplierPartyId: positiveBigintTextSchema,
  name: z.string().min(1).max(512).nullable(),
  bidCount: nonNegativeCountSchema,
  wonCount: nonNegativeCountSchema,
  aboveFloorCount: nonNegativeCountSchema.optional(),
  belowFloorCount: nonNegativeCountSchema.optional(),
  undeterminedCount: nonNegativeCountSchema.optional(),
}).meta({ id: "OrganizationBidder" });

/**
 * 이 학교에 자주 넣는 업체 전부다. 넣은 공고 수가 많은 순이고, 같으면 낙찰이 많은 순, 그다음 업체 id 순이다 — 같은 입력에 같은 순서다.
 * 창은 기관 장부와 같은 "지난 12달"(이번 KST 달 포함, 개찰 KST 달)이고 `period=24m`이면 24달이다. 근거(AGENTS 7): 산출 시각, 창, 업체 회차
 * mart build 계보, 센 공고 수(`auctionCount`)와 업체 수(`bidderCount`). 활성 build가 아직 없으면 계보가 null이고 줄이 없다. 품목을 거른 요청은
 * `meta.items`·`meta.itemUnknown`에 그 거름을, `meta.roundSummaryBuild`에 품목을 가른 회차 요약 build 계보를 되돌려 싣는다 — 두 mart는 다른 때
 * 만들어지므로 둘 다 있어야 응답을 재현한다(AGENTS 7).
 */
export const organizationBiddersV1ResponseSchema = z.strictObject({
  bidders: z.array(organizationBidderSchema).max(maxOrganizationBidders),
  meta: z.strictObject({
    asOf: instantTextSchema,
    window: z.strictObject({ fromMonth: kstMonthTextSchema, throughMonth: kstMonthTextSchema }),
    lineage: martBuildLineageSchema,
    auctionCount: nonNegativeCountSchema,
    bidderCount: nonNegativeCountSchema,
    items: z.array(auctionItemAtomSchema).max(AUCTION_ITEM_ATOMS.length).optional(),
    itemUnknown: z.enum(["include", "only"]).optional(),
    roundSummaryBuild: martBuildLineageSchema.optional(),
    /** 숫자가 담은 결과 수집의 범위다. `include=collected`를 보낸 요청에만 있고, 활성 build가 없으면 null이다(ADR 0141). */
    collected: collectedResultsSchema.nullable().optional(),
  }),
}).meta({ id: "OrganizationBiddersV1Response" });

export type OrganizationBidderWire = z.infer<typeof organizationBidderSchema>;
export type OrganizationBiddersV1Response = z.infer<typeof organizationBiddersV1ResponseSchema>;

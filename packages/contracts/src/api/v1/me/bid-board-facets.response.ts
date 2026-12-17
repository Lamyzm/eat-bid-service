/** @module 책임: 넣을 공고 조건 판의 칸마다 걸리는 공고 수(사업장·참가제한지역·품목·마감 칩) 공개 응답을 소유한다. */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { AUCTION_ITEM_ATOMS, auctionItemAtomSchema } from "../../../values/auction-item";
import { BID_BOARD_DUES, bidBoardDueSchema } from "./bid-board-conditions.query";
import { maxRegisteredBusinesses } from "./business.resource";

/**
 * 한 계정의 사업장 지역을 합친 참가제한지역 수의 상한이다. 체계 전체가 200개 안팎이라(2026-09 실측 186) 넉넉히 둔다 — 넘으면 응답 검증이
 * 깨지는 것이 지역을 말없이 자르는 것보다 낫다.
 */
const maxFacetAreas = 300;

/**
 * 조건 판의 숫자다. **축마다 그 축만 뺀 나머지 조건으로 센다** — 칸 옆 숫자는 "다른 묶음 조건 아래 그 칸에 걸리는 공고 수"다(03-work §3.2 ②).
 * 그래서 사업장 칸들의 합은 `total`과 같지 않다(한 공고가 여러 사업장에 걸린다). `byDue`는 누적 창이다(오늘 ⊂ 사흘 ⊂ 이레 ⊂ 30일).
 * 지역 칸은 계정 사업장 지역을 합친 것만, 품목 칸은 여덟 원자 모두를 0건까지 싣는다 — 0건 칸을 화면이 막으려면 칸이 있어야 한다.
 * 참가제한지역을 관측하지 못한 공고는 지역 밖이라 단정하지 않아(AGENTS 3) 목록에 남으므로 모든 지역 칸·사업장 칸에 함께 센다 — 칸 숫자가
 * 그 칸을 눌렀을 때 목록이 내는 줄 수와 같아야 한다.
 */
export const myBidBoardFacetsV1ResponseSchema = z.strictObject({
  asOf: instantTextSchema,
  // 센 활성 열린 공고 build다. 아직 build가 없으면 null이고 모든 수가 0이다.
  openAuctionBuildId: positiveBigintTextSchema.nullable(),
  total: nonNegativeCountSchema,
  byBusiness: z.array(z.strictObject({ businessId: positiveBigintTextSchema, count: nonNegativeCountSchema }))
    .max(maxRegisteredBusinesses),
  byArea: z.array(z.strictObject({ eligibilityAreaId: positiveBigintTextSchema, count: nonNegativeCountSchema })).max(maxFacetAreas),
  byItem: z.array(z.strictObject({ item: auctionItemAtomSchema, count: nonNegativeCountSchema })).max(AUCTION_ITEM_ATOMS.length),
  byDue: z.array(z.strictObject({ due: bidBoardDueSchema, count: nonNegativeCountSchema })).max(BID_BOARD_DUES.length),
}).meta({ id: "MyBidBoardFacetsV1Response" });

export type MyBidBoardFacetsV1Response = z.infer<typeof myBidBoardFacetsV1ResponseSchema>;

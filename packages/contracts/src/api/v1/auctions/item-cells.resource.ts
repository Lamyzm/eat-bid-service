/**
 * @module 책임: 공고 상세의 "같은 지역·같은 품목 공고" 판이 읽는 칸(참가제한지역 × 품목 원자 집합) 하나의 공고 수·참여·기초금액 요약
 * resource를 정의한다.
 *
 * 칸은 저장된 자원이 아니라 mart 회차 요약에서 매번 다시 세는 파생이다(#499). 그래서 칸에 id가 없고, 품목 원자 집합과 지역 참조가
 * 곧 칸의 뜻이다. 묶음 이름(`축산` 같은)은 싣지 않는다 — 묶음 이름을 데이터에 넣으면 그 정의를 우리가 소유하게 된다.
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../atoms/count";
import { auctionItemAtomSchema } from "../../../values/auction-item";
import { moneyWireSchema } from "../../../values/money";

/**
 * 칸의 품목이다. 품목 라벨이 없는 공고는 eaT가 품목을 제한하지 않은 공고다(원천 판정 T11) — 빈 원자 배열로 두면 "원자를 못 읽음"과
 * 같은 값이 되므로 따로 갈래를 둔다. 어휘 밖 낱말뿐이라 원자를 하나도 못 읽은 공고는 칸을 만들지 않고 응답의 `unknownItemRoundCount`로만
 * 센다(AGENTS 3).
 */
export const itemCellItemsSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("items"),
    items: z.array(auctionItemAtomSchema).min(1).max(8),
  }),
  z.strictObject({ kind: z.literal("no-item-restriction") }),
]).meta({ id: "ItemCellItems" });

/**
 * 칸에서 품목이 실제로 바꾸는 것만 싣는다 — 보통 참여 업체 수와 기초금액 규모다. 낙찰 값(기초금액 대비 %) 분포는 싣지 않는다: 낙찰 값은
 * eaT 복수예비가격 추첨 규칙이 정하는 하한선 분포와 구별되지 않아 품목이 바꾸지 못하고, 보이면 값을 올리라는 근거로 읽힌다(#499 판정 (다),
 * #281 결정 5·6). 둘 다 보간하지 않은 실제 관측값(`percentile_disc`)이다. 참여 수는 명단 줄 수의 중간값이고, 명단 수를 모르는
 * 공고뿐이면 null이다.
 */
export const itemCellStatisticsSchema = z.strictObject({
  medianBaseAmount: moneyWireSchema,
  medianBidderCount: nonNegativeCountSchema.nullable(),
}).meta({ id: "ItemCellStatistics" });

/**
 * 칸에 든 개찰 공고 수가 표본 수다. 공고가 너무 적으면 가운데 값을 내지 않고 `statistics`가 null이다 — 공고 몇 건의 중간값을 칸의 규모처럼
 * 보이지 않게 한다.
 */
export const itemCellCountsSchema = z.strictObject({
  roundCount: nonNegativeCountSchema,
  statistics: itemCellStatisticsSchema.nullable(),
}).meta({ id: "ItemCellCounts" });

/** 지역 안 품목 칸 하나다. `matchesAuction`은 이 공고와 품목 원자 집합이 같은 칸에만 참이다. */
export const auctionItemCellSchema = itemCellCountsSchema.safeExtend({
  items: itemCellItemsSchema,
  matchesAuction: z.boolean(),
}).meta({ id: "AuctionItemCell" });

export type ItemCellItems = z.infer<typeof itemCellItemsSchema>;
export type ItemCellStatistics = z.infer<typeof itemCellStatisticsSchema>;
export type ItemCellCounts = z.infer<typeof itemCellCountsSchema>;
export type AuctionItemCell = z.infer<typeof auctionItemCellSchema>;

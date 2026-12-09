/**
 * @module 책임: 공고 하나의 칸 요약(같은 참가제한지역·같은 하한율·직전 석 달 개찰 공고를 품목 원자 집합으로 나눈 공고 수·참여·기초금액)
 * 공개 응답을 조립한다.
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../atoms/count";
import { codeReferenceSchema } from "../../../values/code-reference";
import { martBuildLineageSchema } from "../../../values/mart-lineage";
import { bidRateWireSchema } from "../../../values/rate";
import { analysisPeriodSchema } from "../analysis/filter.resource";
import { auctionItemCellSchema, itemCellCountsSchema, itemCellItemsSchema } from "./item-cells.resource";

/**
 * 학교 층이다 — 이 공고 구매기관이 기준 달 직전 12달에 낸 개찰 공고다. 창이 비어도 층을 지우지 않고 0건을 싣는다. `priorRoundCount`는
 * 수집한 전 기간에서 이 공고보다 먼저 개찰한 그 학교 공고 수이며, 0일 때만 "이 학교 첫 공고"다 — 12달 창이 비었다는 것만으로 첫 공고라고
 * 단정하지 않는다(AGENTS 3). 지역·하한율·품목으로 거르지 않고, 기관 유형이나 금액 규모로 닮은 학교를 묶지 않는다(AGENTS 5).
 */
export const itemCellOrganizationLayerSchema = z.strictObject({
  period: analysisPeriodSchema,
  counts: itemCellCountsSchema,
  priorRoundCount: nonNegativeCountSchema,
}).meta({ id: "ItemCellOrganizationLayer" });

/**
 * 칸을 셀 수 있는 공고다. `area`는 센 지역이고 `areas`는 이 공고에 붙은 참가제한지역 전부다(고르개). `auctionItems`가 null이면 이 공고의
 * 품목 원자를 읽지 못한 것이다 — 그때는 어느 칸도 `matchesAuction`이 아니고 화면은 지역 전체를 본다.
 *
 * `areaTotal`은 품목 원자를 못 읽은 공고까지 포함한 지역 전체라서, 칸 공고 수의 합에 `unknownItemRoundCount`를 더한 것과 같다.
 * 기간(`period`)은 기준 달 직전 석 달의 양끝 포함 KST 날짜다. 기준 달은 그 공고의 개찰 달이라, 같은 공고를 나중에 열어도 같은 칸을 센다.
 */
export const auctionItemCellsSchema = z.strictObject({
  kind: z.literal("cells"),
  area: codeReferenceSchema,
  areas: z.array(codeReferenceSchema).min(1).max(64),
  floorRate: bidRateWireSchema,
  period: analysisPeriodSchema,
  auctionItems: itemCellItemsSchema.nullable(),
  cells: z.array(auctionItemCellSchema).max(256),
  areaTotal: itemCellCountsSchema,
  unknownItemRoundCount: nonNegativeCountSchema,
}).meta({ id: "AuctionItemCells" });

/**
 * 칸을 정할 수 없는 공고다. 참가제한지역이 관측되지 않았으면 "제한 없음"이 아니라 모름이고(AGENTS 3), 하한율을 모르면 같은 하한율
 * 공고를 고를 수 없다. 추정으로 메우지 않고 그 사실만 싣는다.
 */
export const auctionItemCellsResultSchema = z.discriminatedUnion("kind", [
  auctionItemCellsSchema,
  z.strictObject({ kind: z.literal("area-unobserved") }),
  z.strictObject({ kind: z.literal("floor-rate-unobserved") }),
]).meta({ id: "AuctionItemCellsResult" });

/**
 * 층은 학교 → 칸 → 지역 순서로 넓어진다. 학교 층(`organization`)은 칸 층과 따로 서므로 참가제한지역·하한율을 몰라도 있고, 구매기관을
 * 모를 때만 null이다. 모든 층은 활성 회차 요약 build 하나에서 센다. 계보가 산출 시각과 원천 릴리스를 말한다(AGENTS 7).
 */
export const auctionItemCellsV1ResponseSchema = z.strictObject({
  organization: itemCellOrganizationLayerSchema.nullable(),
  result: auctionItemCellsResultSchema,
  meta: z.strictObject({ build: martBuildLineageSchema }),
}).meta({ id: "EatbidApiV1AuctionItemCells" });

export type ItemCellOrganizationLayer = z.infer<typeof itemCellOrganizationLayerSchema>;
export type AuctionItemCellsResult = z.infer<typeof auctionItemCellsResultSchema>;
export type AuctionItemCellsV1Response = z.infer<typeof auctionItemCellsV1ResponseSchema>;

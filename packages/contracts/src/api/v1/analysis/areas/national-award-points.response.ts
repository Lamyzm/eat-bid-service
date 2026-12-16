/**
 * @module 책임: 전국 낙찰 옅은 점 응답 — 표본 점 줄, 품목 칸마다 건수, 품목별 달별 가운데, 읽은 mart build 계보·기간·표본 수 — 을 소유한다.
 */
import { z } from "zod";

import { kstDateTextSchema, kstMonthTextSchema } from "../../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../../atoms/count";
import { instantTextSchema } from "../../../../atoms/instant";
import { auctionItemAtomSchema } from "../../../../values/auction-item";
import { martBuildLineageSchema } from "../../../../values/mart-lineage";
import { percentagePointDifferenceWireSchema } from "../../../../values/rate";
import { awardPointPeriodSchema } from "./award-points.response";

/**
 * 한 번에 싣는 점의 상한이다. 전국 12달 낙찰이 14만 건 안팎이라 그대로 싣지 않는다. 넘으면 회차 번호의 해시 순으로 고르게 뽑는다 —
 * 개찰 늦은 순으로 자르면 앞쪽 달이 통째로 빠져 날짜 축 그림이 거짓말한다. 같은 build·같은 조건이면 늘 같은 점이 뽑힌다.
 */
export const maxNationalAwardPoints = 20_000;

/**
 * 품목 칸 하나다. 원자는 원문 품목 라벨을 쪼갠 조각(`eatbid:auction-item`)이고, `unrestricted`는 원문이 주요 품목으로 참가를 제한하지
 * 않은 공고다 — 품목을 모르는 것이 아니라 제한이 없다는 사실이다(#496 댓글 2026-12-16). 제목에서 품목을 추정해 채우지 않는다(AGENTS 3).
 */
export const awardItemKeySchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("atom"), atom: auctionItemAtomSchema }),
  z.strictObject({ kind: z.literal("unrestricted") }),
]).meta({ id: "AwardItemKey" });

/** 고른 기간·지역에서 품목 칸마다 걸리는 낙찰 공고 수다. 한 공고가 원자 여럿이면 칸마다 한 번씩 센다 — 칸 합은 전체보다 클 수 있다. */
export const nationalAwardItemFacetSchema = z.strictObject({
  item: awardItemKeySchema,
  count: nonNegativeCountSchema,
}).meta({ id: "NationalAwardItemFacet" });

/**
 * 품목 하나·KST 달 하나의 하한선 위 %p 가운데다. 화면이 percentile을 다시 세지 않도록 서버가 센다(screen-system §9.5). 표본 수를 함께
 * 싣고, 달에 낙찰이 없으면 그 달 줄이 없다(0건을 가운데 0으로 꾸미지 않는다).
 */
export const nationalAwardMonthlySchema = z.strictObject({
  item: awardItemKeySchema,
  month: kstMonthTextSchema,
  medianAboveFloorPp: percentagePointDifferenceWireSchema,
  count: nonNegativeCountSchema,
}).meta({ id: "NationalAwardMonthly" });

/** 옅은 점 하나다. 배경이라 공고·기관 번호를 싣지 않는다 — 짚을 수 없는 점이고, 2만 줄의 무게를 줄인다. */
export const nationalAwardPointSchema = z.strictObject({
  openedAt: instantTextSchema,
  aboveFloorPp: percentagePointDifferenceWireSchema,
}).meta({ id: "NationalAwardPoint" });

/**
 * 전국 낙찰 옅은 점이다. 원천은 활성 참가제한지역 회차 mart(`eligibility_round`) 한 build이고, 품목은 활성 회차 요약 build의 품목 다리표
 * (`org_round_summary_item`, 원문 라벨에서 만든 표)로 가른다. 기간은 그 build 기준 시각까지 거슬러 N달이라 지역 점(`listAreaAwardPoints`)과
 * 경계가 같다.
 *
 * - `points`: 지금 조건의 낙찰 공고, 상한을 넘으면 고르게 뽑은 표본. 한 공고가 여러 지역에 열려도 점 하나다.
 * - `facets.items`: 품목 거름만 뺀 조건(기간·지역)에서 품목 칸마다의 수. 칩 옆 숫자다.
 * - `monthly`: `include=monthly`일 때만 싣는다. 품목 거름만 뺀 조건에서 품목 칸 × 달의 가운데.
 * - `meta.sampleCount`: 지금 조건 전체 수. `points` 길이와 다르면 표본이다.
 *
 * 근거(AGENTS 7): build 계보(계산 판·원천 릴리스·산출 시각·지역 체계), 기간, 표본 수.
 */
export const nationalAwardPointsV1ResponseSchema = z.strictObject({
  points: z.array(nationalAwardPointSchema).max(maxNationalAwardPoints),
  facets: z.strictObject({
    items: z.array(nationalAwardItemFacetSchema),
  }),
  monthly: z.array(nationalAwardMonthlySchema).nullable(),
  meta: z.strictObject({
    lineage: martBuildLineageSchema,
    period: z.strictObject({
      period: awardPointPeriodSchema,
      fromKst: kstDateTextSchema,
      throughKst: kstDateTextSchema,
    }).nullable(),
    sampleCount: nonNegativeCountSchema,
  }),
}).meta({ id: "NationalAwardPointsV1Response" });

export type AwardItemKey = z.infer<typeof awardItemKeySchema>;
export type NationalAwardPointWire = z.infer<typeof nationalAwardPointSchema>;
export type NationalAwardMonthlyWire = z.infer<typeof nationalAwardMonthlySchema>;
export type NationalAwardPointsV1Response = z.infer<typeof nationalAwardPointsV1ResponseSchema>;

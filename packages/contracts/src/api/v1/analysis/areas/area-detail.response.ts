/**
 * @module 책임: 지역 상세의 공개 사실 응답 — 요약(`getAreaSummary`, 요약 숫자·조건 칸 건수)과 분포(`getAreaDistribution`, 하한선 기준 구간·달마다) — 을 소유한다.
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../../atoms/count";
import { percentagePointDifferenceWireSchema } from "../../../../values/rate";
import {
  areaAboveFloorFigureSchema,
  areaBelowFloorFigureSchema,
  areaFacetsSchema,
  areaMetaSchema,
  areaParticipantFigureSchema,
  areaReferenceSchema,
} from "./area-market.resource";

/**
 * 요약 숫자다. 모두 지금 기간·조건의 공고(지역 회차)에서 센다.
 * - `auctionCount`·`organizationCount`: 공고 수와 서로 다른 학교(기관) 수.
 * - `aboveFloorPp`·`participants`: 낙찰 공고만의 가운데값(유찰 공고의 참여 수가 보통 참여를 끌어내리지 않게, ADR 0106 결정 2). 짝수 표본도 정확하다.
 * - `belowFloor`: 하한미달 투찰 비율.
 * - `jointAreaCount`: 이 지역 말고 다른 참가제한지역에도 함께 연 공고 수. `withWholeSidoCount`: 같은 시도 `전체`에도 연 공고 수
 *   (이 지역이 곧 시도 전체면 공고 수와 같다).
 */
export const areaSummaryNumbersSchema = z.strictObject({
  auctionCount: nonNegativeCountSchema,
  organizationCount: nonNegativeCountSchema,
  aboveFloorPp: areaAboveFloorFigureSchema,
  participants: areaParticipantFigureSchema,
  belowFloor: areaBelowFloorFigureSchema,
  jointAreaCount: nonNegativeCountSchema,
  withWholeSidoCount: nonNegativeCountSchema,
}).meta({ id: "AreaSummaryNumbers" });

export const areaSummaryV1ResponseSchema = z.strictObject({
  area: areaReferenceSchema,
  summary: areaSummaryNumbersSchema,
  facets: areaFacetsSchema,
  meta: areaMetaSchema,
}).meta({ id: "AreaSummaryV1Response" });

/**
 * 하한선 기준 구간 하나다. 아래 끝 포함·위 끝 미포함이고 첫 칸은 아래 끝이 없고(하한선 아래 낙찰) 마지막 칸은 위 끝이 없다. 하한선 위
 * 1%p까지는 0.05%p 칸이고 그 위는 넓은 칸 셋이다 — 낙찰 값이 하한선 바로 위에 몰려 있어서다(2026-12-16 운영 build 5284, 가운데 +0.08%p,
 * 95% 지점 +4.98%p). 경계는 응답이 싣고 화면은 다시 선언하지 않는다.
 */
export const areaDistributionBinSchema = z.strictObject({
  fromPp: percentagePointDifferenceWireSchema.nullable(),
  toPp: percentagePointDifferenceWireSchema.nullable(),
  count: nonNegativeCountSchema,
}).meta({ id: "AreaDistributionBin" });

/** 개찰 KST 달 하나다. 기간 첫 달·끝 달은 기간 경계에서 잘린 일부 달일 수 있다. 공고가 없는 달도 0으로 싣는다. */
export const areaMonthSchema = z.strictObject({
  month: kstMonthTextSchema,
  auctionCount: nonNegativeCountSchema,
  aboveFloorPp: areaAboveFloorFigureSchema,
}).meta({ id: "AreaMonth" });

/**
 * 지역 분포다. `bins`는 하한선과의 차를 아는 낙찰 공고를 구간마다 센다 — 표본이 50건 미만이면 `bins`가 비고 `tooFew`가 참이며 화면은
 * 그림 자리에 공고 표를 둔다(05 §5.6). 달마다 숫자는 같은 기간·조건이다.
 */
export const areaDistributionV1ResponseSchema = z.strictObject({
  area: areaReferenceSchema,
  tooFew: z.boolean(),
  bins: z.array(areaDistributionBinSchema).max(32),
  months: z.array(areaMonthSchema).max(13),
  meta: areaMetaSchema,
}).meta({ id: "AreaDistributionV1Response" });

export type AreaSummaryNumbers = z.infer<typeof areaSummaryNumbersSchema>;
export type AreaSummaryV1Response = z.infer<typeof areaSummaryV1ResponseSchema>;
export type AreaDistributionBin = z.infer<typeof areaDistributionBinSchema>;
export type AreaMonth = z.infer<typeof areaMonthSchema>;
export type AreaDistributionV1Response = z.infer<typeof areaDistributionV1ResponseSchema>;

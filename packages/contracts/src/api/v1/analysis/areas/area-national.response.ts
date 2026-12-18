/**
 * @module 책임: 심화 분석 `전국` 탭 응답(`getNationalAreas`) — 시도마다 지도 도형 키·공고 수 사분위·보통 참여와 그 시도의 시군구 지역 목록 — 을 소유한다.
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../../atoms/count";
import { eligibilityAreaSchema, maxEligibilityAreaSelection } from "../../../../values/eligibility-area";
import { areaAboveFloorFigureSchema, areaMetaSchema, areaParticipantFigureSchema } from "./area-market.resource";

/**
 * 시도 지도 도형 키다. `core.code_mapping`이 eaT 참가제한지역 시도 전체 코드를 도형 체계(`svg-maps:south-korea-sido`)로 잇는 명시 매핑의
 * 도형 코드이고 web은 대응을 선언하지 않는다(ADR 0121 결정 3). 한 코드가 두 도형에 걸치면(`전남광주/전체`) 둘 다 싣는다.
 */
export const sidoShapeKeySchema = z.string().regex(/^[a-z][a-z-]{1,31}$/).meta({ id: "SidoShapeKey" });

/** 지역(참가제한지역 코드) 하나의 숫자다. 공고 수는 그 코드를 포함한 공고 수다(함께 연 공고도 센다, ADR 0106 결정 1). */
export const nationalAreaRowSchema = z.strictObject({
  area: eligibilityAreaSchema,
  auctionCount: nonNegativeCountSchema,
  aboveFloorPp: areaAboveFloorFigureSchema,
  participants: areaParticipantFigureSchema,
  // 낙찰 판정이 있는 공고 수다(`include=awarded`일 때만). `auctionCount`는 유찰·결과 모름까지 센다.
  awardedCount: nonNegativeCountSchema.optional(),
}).meta({ id: "NationalAreaRow" });

/**
 * 시도 하나의 낙찰 공고 숫자다(`include=awarded`일 때만). `count`는 시도 안 어느 코드든 포함한 낙찰 공고를 한 번씩 세고, `quartile`은 그
 * 수의 사분위(지도 칠), `aboveFloorPp`는 그 공고들의 낙찰 값 가운데다(50건 판정은 지역 줄과 같다).
 */
export const nationalSidoAwardedSchema = z.strictObject({
  count: nonNegativeCountSchema,
  quartile: z.number().int().min(1).max(4).nullable(),
  aboveFloorPp: areaAboveFloorFigureSchema,
}).meta({ id: "NationalSidoAwarded" });

/**
 * 시도 하나다. `auctionCount`·`participants`는 시도 안 어느 코드든 포함한 공고를 **한 번씩** 센다 — 지역 줄을 더하면 함께 연 공고가 겹쳐
 * 센다. `quartile`은 공고가 있는 시도들 사이에서 공고 수의 사분위(1이 가장 적음)이고 공고가 없으면 null이다.
 * `whole`은 시도 전체 제한 코드(화면 `제한 없음`)의 줄이고 `areas`는 시군구 줄이다. 도형 매핑이 없는 시도는 `shapeKeys`가 비고 목록에만 남는다.
 */
export const nationalSidoSchema = z.strictObject({
  sido: eligibilityAreaSchema,
  shapeKeys: z.array(sidoShapeKeySchema).max(4),
  auctionCount: nonNegativeCountSchema,
  quartile: z.number().int().min(1).max(4).nullable(),
  participants: areaParticipantFigureSchema,
  whole: nationalAreaRowSchema.nullable(),
  areas: z.array(nationalAreaRowSchema).max(maxEligibilityAreaSelection),
  awarded: nationalSidoAwardedSchema.optional(),
}).meta({ id: "NationalSido" });

/**
 * 전국 탭이다. 공개 사실이라 계정과 무관하게 같은 답이다. 조건은 기간·낙찰 방식·하한율만 받는다. 시도 전체 코드가 core에 없어 시도로
 * 묶지 못한 코드는 `ungrouped`에 남는다(지도·시도 목록에서 사라지지 않게).
 */
export const nationalAreasV1ResponseSchema = z.strictObject({
  sidos: z.array(nationalSidoSchema).max(64),
  ungrouped: z.array(nationalAreaRowSchema).max(maxEligibilityAreaSelection),
  meta: areaMetaSchema,
  // 전국 낙찰 공고 수다(`include=awarded`일 때만). 한 공고를 한 번 센다.
  awardedCount: nonNegativeCountSchema.optional(),
}).meta({ id: "NationalAreasV1Response" });

export type NationalAreaRow = z.infer<typeof nationalAreaRowSchema>;
export type NationalSido = z.infer<typeof nationalSidoSchema>;
export type NationalAreasV1Response = z.infer<typeof nationalAreasV1ResponseSchema>;

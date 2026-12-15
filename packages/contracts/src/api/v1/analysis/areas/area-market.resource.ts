/**
 * @module 책임: 심화 분석 지역 읽기(전국·지역 상세·내 지역)가 함께 쓰는 값 — 기간, 조건 query, 표본 50건 판정 숫자(`value | too-few`),
 * 지역 참조, 조건 칸의 "바꾸면 남는 건수", 응답 meta — 를 소유한다.
 *
 * 세 화면의 숫자가 한 mart(`eligibility_round`)에서 나오므로 판정 꼴도 한 곳에 둔다. 화면마다 다른 꼴을 두면 같은 지역의 `–`와 숫자가
 * 화면마다 갈린다(ADR 0121 결정 1·2).
 */
import { z } from "zod";

import { bidRateTextSchema, canonicalDecimalTextSchema } from "../../../../atoms/decimal";
import { kstDateTextSchema } from "../../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../../atoms/count";
import { positiveBigintTextSchema } from "../../../../atoms/identifier";
import { martBuildLineageSchema } from "../../../../values/mart-lineage";
import { eligibilityAreaSchema } from "../../../../values/eligibility-area";
import { moneyWireSchema } from "../../../../values/money";
import { bidRateWireSchema, percentagePointDifferenceWireSchema, ratioWireSchema } from "../../../../values/rate";
import { awardPointPeriodSchema } from "./award-points.response";

/**
 * 숫자를 내는 표본 하한이다. 고른 기간·조건에서 그 숫자의 표본이 이보다 적으면 서버가 `too-few`로 돌려주고 화면은 `–`를 그린다
 * (사장님 12-14 결정 8, ADR 0121 결정 2). 화면은 `count`를 보고 다시 가르지 않는다.
 */
export const AREA_FIGURE_MIN_SAMPLE = 50;

/**
 * 기초금액 범위 칸이다. 경계는 2026-12-16 운영 활성 build(5284)의 기초금액 분포(10%·50%·90% = 약 237만·1,368만·4,976만 원)를 다섯 칸으로
 * 나눈 것이고 아래 끝을 포함한다. 금액 경계는 응답 `facets.baseAmountBands`가 함께 실어 화면이 숫자를 다시 선언하지 않는다.
 */
export const AREA_BASE_AMOUNT_BANDS = ["under-5m", "5m-10m", "10m-30m", "30m-50m", "50m-plus"] as const;
export const areaBaseAmountBandSchema = z.enum(AREA_BASE_AMOUNT_BANDS).meta({ id: "AreaBaseAmountBand" });

/**
 * 지역 숫자의 조건이다. 축마다 값 하나만 고르고 축 사이는 AND다(한 줄 목록 꼴, 08 §8.6). 보내지 않은 축은 거르지 않는다.
 * 낙찰 방식·품목은 코드값 숫자 id이고 하한율은 소수 셋째 자리다. 이름·라벨 문자열은 받지 않는다(AGENTS 2).
 */
export const areaConditionsQuerySchema = z.strictObject({
  period: awardPointPeriodSchema.default("12m"),
  awardMethod: positiveBigintTextSchema.optional(),
  floorRate: bidRateTextSchema.optional(),
  item: positiveBigintTextSchema.optional(),
  baseAmountBand: areaBaseAmountBandSchema.optional(),
}).meta({ id: "AreaConditionsQuery" });

/** 낙찰 값 가운데(하한선 위 %p)다. 표본은 하한선과의 차를 아는 낙찰 공고 수다. */
export const areaAboveFloorFigureSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("value"), value: percentagePointDifferenceWireSchema, count: nonNegativeCountSchema }),
  z.strictObject({ kind: z.literal("too-few"), count: nonNegativeCountSchema }),
]).meta({ id: "AreaAboveFloorFigure" });

/** 보통 참여(낙찰 공고 명단 업체 수의 가운데)다. 짝수 표본이면 소수 첫째 자리(.5)가 생긴다. */
export const areaParticipantFigureSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("value"), value: canonicalDecimalTextSchema, count: nonNegativeCountSchema }),
  z.strictObject({ kind: z.literal("too-few"), count: nonNegativeCountSchema }),
]).meta({ id: "AreaParticipantFigure" });

/**
 * 하한미달 비율이다. 표본은 하한미달을 셀 수 있었던 공고 수이고, 비율의 분자·분모(투찰 수)를 함께 싣는다 — 비율만 두면 "몇 건 중"을
 * 말할 수 없다(AGENTS 7).
 */
export const areaBelowFloorFigureSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("value"),
    value: ratioWireSchema,
    belowFloorBidCount: nonNegativeCountSchema,
    bidCount: nonNegativeCountSchema,
    count: nonNegativeCountSchema,
  }),
  z.strictObject({ kind: z.literal("too-few"), count: nonNegativeCountSchema }),
]).meta({ id: "AreaBelowFloorFigure" });

/**
 * 지역 하나다. `area`는 eaT 참가제한지역 코드 참조이고 `sido`는 같은 체계의 그 시도 `전체` 코드다(이 지역이 곧 시도 전체면 같은 값).
 * 시도 묶음은 이 체계의 소스 형식 사실(앞 두 자리 + `000`)로 서버가 정한다(AGENTS 6).
 */
export const areaReferenceSchema = z.strictObject({
  area: eligibilityAreaSchema,
  sido: eligibilityAreaSchema.nullable(),
  wholeSido: z.boolean(),
}).meta({ id: "AreaReference" });

/** 조건 칸 하나다. `applied`는 지금 켜져 있는지, `ifToggled`는 이 칸 하나를 누르면(켜면 그 축을 이 값으로 바꾸고 끄면 그 축을 뺌) 남는 공고 수다. */
const toggleCountShape = { applied: z.boolean(), ifToggled: nonNegativeCountSchema };

/**
 * 조건 판의 칸마다 숫자다(PDR-0032 결정 13, 08 §8.6). 판이 한 줄 목록 꼴이라 숫자는 **그 칸을 바꾸면 남는 건수**다 — 화면이 넣을 공고의
 * "그 칸에 걸리는 공고 수"와 서로 바꿔 계산하지 않도록 서버가 센다. 셈의 대상은 그 기간·조건의 공고(지역 회차) 수다.
 *
 * - `periods`: 기간마다, 다른 조건은 지금 그대로 둔 건수다.
 * - 낙찰 방식·하한율·품목 칸은 그 지역·기간에 한 번이라도 나온 값만 있다(라벨 없는 코드는 `label`이 null). 품목을 알 수 없는 공고는
 *   품목 칸에 없고 품목을 켜면 빠진다.
 * - 기초금액 칸은 늘 다섯이고 금액 경계(`min` 포함, `max` 미포함, 마지막 칸은 위 끝 없음)를 싣는다.
 */
export const areaFacetsSchema = z.strictObject({
  periods: z.array(z.strictObject({ period: awardPointPeriodSchema, count: nonNegativeCountSchema })).length(2),
  awardMethods: z.array(z.strictObject({ awardMethod: positiveBigintTextSchema, label: z.string().min(1).max(256).nullable(), ...toggleCountShape })).max(64),
  floorRates: z.array(z.strictObject({ floorRate: bidRateWireSchema, ...toggleCountShape })).max(64),
  items: z.array(z.strictObject({ item: positiveBigintTextSchema, label: z.string().min(1).max(256).nullable(), ...toggleCountShape })).max(64),
  baseAmountBands: z.array(z.strictObject({
    band: areaBaseAmountBandSchema,
    min: moneyWireSchema,
    max: moneyWireSchema.nullable(),
    ...toggleCountShape,
  })).length(AREA_BASE_AMOUNT_BANDS.length),
}).meta({ id: "AreaFacets" });

/**
 * 응답 근거다(AGENTS 7). 계보는 읽은 참가제한지역 mart build 하나이고(계산 판·원천 릴리스·산출 시각·지역 체계), 기간은 그 build 기준
 * 시각의 KST 날짜까지 거슬러 N달이다. `calculationVersion`은 서버 셈 규칙(50건 하한·가운데값·조건)의 판이다. `sampleCount`는 지금
 * 기간·조건에 걸리는 공고 수다. 활성 build가 아직 없으면 계보 값이 모두 null이고 기간이 null이다(오류가 아니라 파생물이 아직 없는 상태).
 */
export const areaMetaSchema = z.strictObject({
  lineage: martBuildLineageSchema,
  period: z.strictObject({ period: awardPointPeriodSchema, fromKst: kstDateTextSchema, throughKst: kstDateTextSchema }).nullable(),
  calculationVersion: z.string().min(1).max(32),
  sampleCount: nonNegativeCountSchema,
}).meta({ id: "AreaMeta" });

export type AreaConditionsQuery = z.output<typeof areaConditionsQuerySchema>;
export type AreaBaseAmountBand = z.infer<typeof areaBaseAmountBandSchema>;
export type AreaAboveFloorFigure = z.infer<typeof areaAboveFloorFigureSchema>;
export type AreaParticipantFigure = z.infer<typeof areaParticipantFigureSchema>;
export type AreaBelowFloorFigure = z.infer<typeof areaBelowFloorFigureSchema>;
export type AreaReference = z.infer<typeof areaReferenceSchema>;
export type AreaFacets = z.infer<typeof areaFacetsSchema>;
export type AreaMeta = z.infer<typeof areaMetaSchema>;

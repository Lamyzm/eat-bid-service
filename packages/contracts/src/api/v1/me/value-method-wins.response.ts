/**
 * @module 책임: 값 방식 집계(`getMyValueMethodWins`)의 공개 응답 — 센 달 구간, 방식(그 달 선정·K2·B0·V6)마다 견준 공고에서 센 실제 낙찰과 그
 * 방식 값이었다면의 낙찰·금액과 달마다 숫자, 고른 방식의 놓친 공고 목록(opt-in), 사업장마다·해마다
 * 숫자(opt-in, #1244), 근거 — 를 소유한다(PDR-0038 결정 9, #1241).
 *
 * 홈 `놓쳤지만 eatbid면 낙찰` 펼침과 결과 `월별 낙찰`·`eatbid 값이었다면 낙찰`이 이 응답으로 방식별 표를 그린다. 표는 보기만 한다 — 방식을
 * 고르는 계약은 없다(값 모델 장부 사장님 결정 4).
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { moneyWireSchema } from "../../../values/money";
import { auctionLedgerValueSchema } from "./auction-ledger.response";
import { myAuctionLedgerResultSchema } from "./auction-ledger-mine.response";
import { maxRegisteredBusinesses } from "./business.resource";
import { resultPeriodsMaxYears } from "./result-periods.response";

/**
 * 방식이다. `selected`는 그 달 업체마다 고른 방식의 값(화면 이름 `eatbid 추천`, 장부 `include=replay`·홈 `replayWins`와 같음)이고, `k2`·`b0`·`v6`는 그 방식 줄만 본
 * 값이다 — 줄이 없으면 B0로 물러서지 않는다.
 */
export const VALUE_METHODS = ["selected", "k2", "b0", "v6"] as const;
export const valueMethodSchema = z.enum(VALUE_METHODS).meta({ id: "ValueMethod" });
/** 그 달 선정이 고를 수 있는 방식이다. */
export const selectableValueMethodSchema = valueMethodSchema.exclude(["selected"]).meta({ id: "SelectableValueMethod" });

/** 달마다 숫자가 싣는 달 수의 상한이다. 결과 화면 `연`(12달)과 홈(12달)보다 넉넉히 둔다 — 구간이 더 길면 마지막 24달만 싣는다. */
export const maxValueMethodMonths = 24;
/** 놓친 공고 한 쪽의 줄 수다. */
export const valueMethodMissedPageSize = 50;

/**
 * 견준 공고에서 센 실제 낙찰과 그 방식 값이었다면의 낙찰이다. 모두 공고 단위다. 홈 `MyHomeReplayFigures`와 같은 뜻·같은 모양이다.
 *
 * - `compared`: 내 사업장 줄 가운데 하나라도 그 방식 값이 있는 공고다.
 * - `won`·`wonAmount`: 그 가운데 실제로 낙찰한 공고와 낸 금액의 합이다. `missed` = `compared` − `won`.
 * - `replayWon`·`replayAmount`: 그 방식 값이었다면 낙찰인 공고와 그 값 금액(기초금액 × 값)의 합이다. 실제 결과와 상관없이 센다. 한 공고에서
 *   여러 사업장의 값이 낙찰이면 가장 낮은 값 하나만 센다.
 * - `replayWonMissed`·`replayAmountMissed`: 놓친 공고 가운데 그 값이었다면 낙찰인 공고와 금액이다.
 */
export const valueMethodFiguresSchema = z.strictObject({
  compared: nonNegativeCountSchema,
  won: nonNegativeCountSchema,
  wonAmount: moneyWireSchema,
  replayWon: nonNegativeCountSchema,
  replayAmount: moneyWireSchema,
  missed: nonNegativeCountSchema,
  replayWonMissed: nonNegativeCountSchema,
  replayAmountMissed: moneyWireSchema,
}).meta({ id: "ValueMethodFigures" });

/** 방식 하나의 구간 숫자와 달마다 숫자다(오래된 달부터). 견준 공고가 없는 달은 0건·0원이다 — 화면은 `compared` 0으로 그 달 막대를 그리지 않는다. */
export const valueMethodRowSchema = z.strictObject({
  method: valueMethodSchema,
  figures: valueMethodFiguresSchema,
  months: z.array(z.strictObject({ month: kstMonthTextSchema, figures: valueMethodFiguresSchema })).max(maxValueMethodMonths),
  /**
   * 센 구간 안 해마다 숫자다(`include=years`에만, #1244). 오래된 해부터이고 첫 해·마지막 해는 구간에 든 달만 합친다(결과 기간 집계
   * `years`와 같은 구간). 재생 값이 없는 해는 `compared` 0이다 — 화면은 그 해 막대를 그리지 않는다.
   */
  years: z.array(z.strictObject({ fromMonth: kstMonthTextSchema, throughMonth: kstMonthTextSchema, figures: valueMethodFiguresSchema }))
    .max(resultPeriodsMaxYears).optional(),
}).meta({ id: "ValueMethodRow" });

/**
 * 사업장 하나만 본 방식 숫자다(`include=businesses`, #1244). 그 사업장이 넣은 공고만 세므로 사업장 × 공고 단위이고, `businessId`를 그 사업장
 * 하나로 부른 응답의 `compared`·`replayWon`과 같다. 결과 `그달 낙찰` 사업장별 표의 eatbid 열이 방식 단추를 따라 이 가운데 하나를 보인다
 * (기본은 `selected`). 원본 업체로 이어지지 않은 사업장은 재생 값이 없어 모두 0이고 `linked`가 거짓이다.
 */
export const valueMethodBusinessSchema = z.strictObject({
  businessId: positiveBigintTextSchema,
  linked: z.boolean(),
  methods: z.array(z.strictObject({
    method: valueMethodSchema,
    compared: nonNegativeCountSchema,
    replayWon: nonNegativeCountSchema,
  })).length(VALUE_METHODS.length),
}).meta({ id: "ValueMethodBusiness" });

/**
 * 고른 방식의 놓친 공고 하나다 — 고른 사업장 어느 곳도 낙찰하지 못했고 그 방식 값이었다면 낙찰인 공고다. 값은 결과 장부와 같은 규칙이다.
 *
 * - `methodValue`: 그 방식 값(기초금액 대비 %·원)이다. 사업장마다 다르면 낙찰인 값 가운데 가장 낮은 값이다(숫자의 금액과 같다).
 * - `floor`·`winning`: 하한과 실제 낙찰 값이다. 재생 낙찰은 재생 성적 build가 이 공고의 결과로 이미 판정했으므로 거의 늘 있지만, 장부 규칙으로
 *   옮길 수 없는 두 경우가 남아 null을 둔다 — 예정가격이 기초금액과 견줄 수 없는 회차(장부 `floor`도 null)와, eaT 낙찰 결정이 없고 하한 위
 *   최저를 둘 이상이 같은 값으로 내 장부가 결과를 판정하지 못한 회차(`winning` null). 비운 값을 추측해 채우지 않는다(AGENTS 3).
 * - `winner`: 실제 낙찰 업체다(장부 `winner`와 같은 규칙). 업체를 가리지 못하는 회차가 있어 null을 둔다.
 * - `mine`: 이 공고에 넣은 고른 사업장마다 내 값과 결과다.
 */
export const valueMethodMissedAuctionSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  openedAt: instantTextSchema,
  organization: z.strictObject({
    organizationId: positiveBigintTextSchema,
    label: z.string().min(1).max(200).nullable(),
  }),
  itemLabel: z.string().min(1).max(512).nullable(),
  /** 공고 제목 관측이다. `include=title`을 물은 요청에만 있고, 관측이 없으면 null이다(#1182). */
  title: z.string().min(1).max(500).nullable().optional(),
  bidderCount: nonNegativeCountSchema.nullable(),
  baseAmount: moneyWireSchema,
  floor: auctionLedgerValueSchema.nullable(),
  methodValue: auctionLedgerValueSchema,
  winning: auctionLedgerValueSchema.nullable(),
  winner: z.strictObject({ supplierPartyId: positiveBigintTextSchema, name: z.string().min(1).max(512).nullable() }).nullable(),
  mine: z.array(z.strictObject({
    businessId: positiveBigintTextSchema,
    value: auctionLedgerValueSchema.nullable(),
    result: myAuctionLedgerResultSchema,
  })).min(1).max(maxRegisteredBusinesses),
}).meta({ id: "ValueMethodMissedAuction" });

/** 고른 방식의 놓친 공고 한 쪽이다. 개찰 날짜 늦은 순이고 같은 날이면 공고 id 큰 순이다. `total`은 그 방식의 `replayWonMissed`와 같다. */
export const valueMethodMissedSchema = z.strictObject({
  method: valueMethodSchema,
  total: nonNegativeCountSchema,
  rows: z.array(valueMethodMissedAuctionSchema).max(valueMethodMissedPageSize),
  /** 다음 쪽 키다. 마지막 쪽이면 null이다. */
  nextCursor: positiveBigintTextSchema.nullable(),
}).meta({ id: "ValueMethodMissed" });

/**
 * 그 달 선정 값이 어느 방식의 값과 같은가다(`include=selected-source`, #1416). `method`가 있으면 그 구간의 모든 사업장·공고에서 선정 값과 그 방식 값이,
 * 낙찰 여부까지 같다 — 두 줄의 숫자가 같으므로 화면이 한 줄로 합칠 수 있다.
 *
 * null이면 합치지 않는다. 달이나 사업장마다 고른 방식이 다르거나, 한 계정의 사업장끼리 나눈 값이라 어느 방식의 값과도 다르거나(ADR 0142), 견준 공고가 없는
 * 구간이다. 방식의 이름이 아니라 값으로 판정한다. 달은 방식 줄의 `months`와 같은 달이다.
 */
export const valueMethodSelectedSourceSchema = z.strictObject({
  method: selectableValueMethodSchema.nullable(),
  months: z.array(z.strictObject({ month: kstMonthTextSchema, method: selectableValueMethodSchema.nullable() })).max(maxValueMethodMonths),
}).meta({ id: "ValueMethodSelectedSource" });

/**
 * 고른 사업장들(없으면 계정 전부)이 센 달 구간에 넣은 공고의 값 방식 집계다.
 *
 * - `methods`는 늘 `selected`·`k2`·`b0`·`v6` 순서다. `selected`는 홈 `놓쳤지만 eatbid면 낙찰`과 같은 숫자라 기본 칸과 펼친 표가 맞는다.
 *   방식마다 견준 공고가 다를 수 있다 — 그 방식 값이 없는 공고는 그 방식의 `compared`에 들지 않는다.
 * - `businesses`·`selectedSource`와 방식 줄의 `years`는 `include=`로 고른 요청에만 있다(#1244·#1416).
 * - 근거(AGENTS 7): 산출 시각, 계산 판, 회차 요약 build, 재생 성적 build. 표본 수는 방식마다의 `compared`다.
 */
export const myValueMethodWinsV1ResponseSchema = z.strictObject({
  fromMonth: kstMonthTextSchema,
  throughMonth: kstMonthTextSchema,
  methods: z.array(valueMethodRowSchema).length(VALUE_METHODS.length),
  missed: valueMethodMissedSchema.optional(),
  businesses: z.array(valueMethodBusinessSchema).max(maxRegisteredBusinesses).optional(),
  selectedSource: valueMethodSelectedSourceSchema.optional(),
  basis: z.strictObject({
    asOf: instantTextSchema,
    calculationVersion: z.string().min(1).max(64),
    /** 회차 요약 활성 build다. 없으면 null이고 숫자는 모두 0이다. */
    roundSummaryBuildId: positiveBigintTextSchema.nullable(),
    /** 다시 계산한 값을 읽은 재생 성적 활성 build다. 성적 build가 없거나 값을 물을 공고가 없으면 null이다. */
    replayBuild: z.strictObject({ buildId: positiveBigintTextSchema, computedAt: instantTextSchema }).nullable(),
  }),
}).meta({ id: "MyValueMethodWinsV1Response" });

export type ValueMethod = z.output<typeof valueMethodSchema>;
export type SelectableValueMethod = z.output<typeof selectableValueMethodSchema>;
export type ValueMethodSelectedSourceWire = z.output<typeof valueMethodSelectedSourceSchema>;
export type ValueMethodFiguresWire = z.output<typeof valueMethodFiguresSchema>;
export type ValueMethodRowWire = z.output<typeof valueMethodRowSchema>;
export type ValueMethodBusinessWire = z.output<typeof valueMethodBusinessSchema>;
export type ValueMethodMissedAuctionWire = z.output<typeof valueMethodMissedAuctionSchema>;
export type ValueMethodMissedWire = z.output<typeof valueMethodMissedSchema>;
export type MyValueMethodWinsV1Response = z.output<typeof myValueMethodWinsV1ResponseSchema>;

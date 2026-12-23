/**
 * @module 책임: 결과 화면 기간 집계(`getMyResultPeriods`)의 공개 응답 — 센 달 구간(기본은 2017년 12월부터 이번 달까지)의 달마다·해마다·구간
 * 전체의 넣은 공고·결과 갈래·다시 계산한 값(재생) 낙찰 숫자, 고른 달의 날짜별 숫자(opt-in), 사업장마다의 같은 숫자, 달마다 확정 리포트 발행
 * 여부, 근거 — 를 소유한다.
 */
import { z } from "zod";

import { kstDateTextSchema, kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { maxRegisteredBusinesses } from "./business.resource";

/**
 * 결과 기록이 시작하는 달이다. 우리가 가진 eaT 개찰 결과가 2017년 12월부터라 기간 단추·연도 목록·전체 기간이 모두 이 달에서 시작한다
 * (PDR-0035 결정 6). 달 구간을 보내지 않은 응답의 `fromMonth`가 이 값이고 화면은 이 상수를 다시 선언하지 않는다.
 */
export const resultPeriodsFirstMonth = "2017-12";

/** 응답이 싣는 달 수의 상한이다. 2017년 12월부터 20년치다 — 달이 하나씩 늘어도 계약을 고치지 않게 넉넉히 둔다. */
export const resultPeriodsMaxMonths = 240;
/** 응답이 싣는 해 수의 상한이다. 달 상한과 같은 20년에 앞뒤 걸친 해 하나를 더했다. */
export const resultPeriodsMaxYears = 21;

/**
 * 지금 방식으로 다시 계산한 값(재생, PDR-0034)이었다면 낙찰했을 공고 수다. 장부 `include=replay`의 줄 값(ADR 0128)을 그대로 센다 — 그 개찰
 * 달의 선정 모델, 없으면 그 업체 B0이고, 하한 90%가 아닌 공고에는 값이 없다.
 *
 * - `counted`: 기간 안 넣은 공고 중 다시 계산한 값이 있는 공고가 하나 이상이다. `compared`는 내 사업장 줄 가운데 하나라도 값이 있는 공고 수(표본),
 *   `won`은 그중 어느 사업장의 값이든 그 값이었다면 낙찰했을 공고 수, `inSample`은 그중 모델을 고르거나 학습할 때 본 달의 공고 수다(표본 안, 화면의
 *   `학습에 쓴 달` 표지). 실제 결과와 상관없이 센다.
 * - `none`: 값이 있는 공고가 하나도 없다(재생 기간 밖, 하한 88% 공고뿐, 재생 대상이 아닌 업체). 0건과 다르다 — 화면은 막대를 그리지 않는다.
 *
 * 실제 낙찰(`won`)은 값이 있는지와 상관없이 넣은 공고 전부에서 센다(PDR-0034 결정 3). 값이 없는 공고 수는 `entered - compared`다.
 */
export const myResultReplayFiguresSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("counted"),
    compared: nonNegativeCountSchema,
    won: nonNegativeCountSchema,
    inSample: nonNegativeCountSchema,
  }),
  z.strictObject({ kind: z.literal("none") }),
]).meta({ id: "MyResultReplayFigures" });

/**
 * 한 기간(달·해·전체)의 숫자다. 공고 단위로 센다(PDR-0038 결정 9) — 사업장 둘이 같은 공고에 넣어도 넣은 공고(`entered`)는 1건이고, 그 공고의
 * 결과는 낙찰 > 하한 위 > 하한미달 순서로 가장 좋은 사업장의 결과다. 세 결과가 없는 공고는 유찰 > 명단 대기 > 결과 모름 순서로 한 갈래에 센다.
 * 여섯 갈래의 합이 `entered`다. 사업장 하나만 센 숫자(`businesses`)는 장부의 줄(공고 × 사업장)과 같고, 같은 달이면 그 사업장 장부의 `summary`와
 * 같은 숫자다.
 */
export const myResultFiguresSchema = z.strictObject({
  entered: nonNegativeCountSchema,
  won: nonNegativeCountSchema,
  aboveFloor: nonNegativeCountSchema,
  belowFloor: nonNegativeCountSchema,
  failed: nonNegativeCountSchema,
  unknown: nonNegativeCountSchema,
  rosterPending: nonNegativeCountSchema,
  replay: myResultReplayFiguresSchema,
}).meta({ id: "MyResultFigures" });

/**
 * 그 달의 확정 월간 리포트(PDR-0018, ADR 0097)가 이 계정에 발행됐는가다. 결과 화면이 그 달을 고르면 `M월 리포트 ›`를 걸지 정한다
 * (PDR-0035 결정 6). 리포트 보관(#743)이 생기기 전에는 모든 달이 `not-issued`다.
 *
 * `issued`에 칸이 없는 까닭: 링크는 달 하나로 `내 계정 → 지난 리포트`(#1092)의 그 달을 연다. 발행 시각·고친 판은 그 화면이 보이고 결과 화면은
 * 보이지 않는다. 나중에 결과 화면이 그 값을 보여야 하면 key를 더하지 말고 opt-in query로 더한다(ADR 0129 결정 1).
 */
export const myResultMonthReportSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("issued") }),
  z.strictObject({ kind: z.literal("not-issued") }),
]).meta({ id: "MyResultMonthReport" });

export const myResultMonthSchema = z.strictObject({
  month: kstMonthTextSchema,
  figures: myResultFiguresSchema,
}).meta({ id: "MyResultMonth" });

/**
 * 여러 달을 합친 기간이다. 해는 그해 달 가운데 센 구간에 든 달만 합친 것이고(구간이 없으면 첫 해는 기록 첫 달부터, 올해는 이번 달까지),
 * `total`은 센 구간 전체다(구간이 없으면 전체 기간).
 */
/**
 * 고른 달(`daysOfMonth`)의 날짜마다 숫자다. 고른 사업장들을 공고 단위로 센다. 넣은 공고가 있는 날만 오래된 날부터 싣고, 이번 달이면 지금까지
 * 개찰한 공고만 센다. 홈 `이번 달 낙찰`의 `days`와 같은 셈이다.
 */
export const myResultDaysOfMonthSchema = z.strictObject({
  month: kstMonthTextSchema,
  days: z.array(z.strictObject({ day: kstDateTextSchema, figures: myResultFiguresSchema })).max(31),
}).meta({ id: "MyResultDaysOfMonth" });

export const myResultSpanSchema = z.strictObject({
  fromMonth: kstMonthTextSchema,
  throughMonth: kstMonthTextSchema,
  figures: myResultFiguresSchema,
}).meta({ id: "MyResultSpan" });

/**
 * 한 범위(고른 사업장들의 합 또는 사업장 하나)의 달마다·해마다·구간 전체 숫자다. `months`는 센 구간(없으면 기록 첫 달부터 이번 KST 달까지)의
 * 달을 0건 달도 빠짐없이 오래된 순으로 싣는다. 아직 오지 않은 달은 싣지 않고, 이번 달은 지금까지 개찰한 공고만 센다(결과 장부와 같은 창).
 * 같은 달이면 구간을 어떻게 골랐는지와 상관없이 같은 숫자다.
 */
export const myResultPeriodsSchema = z.strictObject({
  months: z.array(myResultMonthSchema).max(resultPeriodsMaxMonths),
  years: z.array(myResultSpanSchema).max(resultPeriodsMaxYears),
  total: myResultSpanSchema,
}).meta({ id: "MyResultPeriods" });

/** 사업장 하나의 같은 숫자다. 원본 업체로 이어지지 않은 사업장은 명단 줄이 없고 `linked`가 거짓이다 — 0건을 미참여로 읽지 않게 한다. */
export const myResultBusinessSchema = myResultPeriodsSchema.safeExtend({
  businessId: positiveBigintTextSchema,
  linked: z.boolean(),
}).meta({ id: "MyResultBusiness" });

/**
 * 계정의 고른 사업장들(없으면 전부)이 센 달 구간에 넣은 공고의 기간 집계다. `fromMonth`·`throughMonth`가 실제로 센 구간이고, 달 구간을 보내지
 * 않으면 2017년 12월부터 이번 달까지다.
 *
 * - 맨 위 숫자(`months`·`years`·`total`)는 고른 사업장들을 공고 단위로 센 숫자이고(PDR-0038 결정 9), `businesses`는 같은 숫자를 사업장마다 낸다.
 *   그래서 `businesses`를 더하면 한 공고에 여러 사업장이 넣은 만큼 맨 위 숫자보다 크다. 화면은 기간을 다시 합치지 않는다(ADR 0129 결정 1).
 * - `daysOfMonth`는 query로 달을 골랐을 때만 있다 — 보내지 않은 옛 화면의 응답은 그대로다(`time-and-value-contracts.md` §7).
 * - `reports`는 달마다의 확정 리포트 발행 여부다. 사업장 고르기와 상관없는 계정 사실이라 숫자와 따로 둔다.
 * - 근거(AGENTS 7): 산출 시각, 계산 판, 읽은 회차 요약 build, 다시 계산한 값을 읽은 재생 성적 build. 표본 수는 숫자마다의 `entered`·`compared`다.
 */
export const myResultPeriodsV1ResponseSchema = myResultPeriodsSchema.safeExtend({
  fromMonth: kstMonthTextSchema,
  throughMonth: kstMonthTextSchema,
  daysOfMonth: myResultDaysOfMonthSchema.optional(),
  reports: z.array(z.strictObject({ month: kstMonthTextSchema, report: myResultMonthReportSchema })).max(resultPeriodsMaxMonths),
  businesses: z.array(myResultBusinessSchema).max(maxRegisteredBusinesses),
  meta: z.strictObject({
    asOf: instantTextSchema,
    calculationVersion: z.string().min(1).max(32),
    /** 회차 요약 활성 build다. 없으면 null이고 숫자는 모두 0이다. */
    roundSummaryBuildId: positiveBigintTextSchema.nullable(),
    /** 다시 계산한 값을 읽은 재생 성적 활성 build다. 성적 build가 없거나 값을 물을 공고가 없으면 null이다. */
    replayBuild: z.strictObject({ buildId: positiveBigintTextSchema, computedAt: instantTextSchema }).nullable(),
  }),
}).meta({ id: "MyResultPeriodsV1Response" });

export type MyResultReplayFiguresWire = z.output<typeof myResultReplayFiguresSchema>;
export type MyResultFiguresWire = z.output<typeof myResultFiguresSchema>;
export type MyResultMonthReportWire = z.output<typeof myResultMonthReportSchema>;
export type MyResultMonthWire = z.output<typeof myResultMonthSchema>;
export type MyResultDaysOfMonthWire = z.output<typeof myResultDaysOfMonthSchema>;
export type MyResultSpanWire = z.output<typeof myResultSpanSchema>;
export type MyResultPeriodsWire = z.output<typeof myResultPeriodsSchema>;
export type MyResultBusinessWire = z.output<typeof myResultBusinessSchema>;
export type MyResultPeriodsV1Response = z.output<typeof myResultPeriodsV1ResponseSchema>;

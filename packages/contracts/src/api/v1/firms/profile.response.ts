/**
 * @module 책임: 업체 상세 머리·요약(`getFirmProfile`)의 공개 응답 — 업체 머리, 보는 범위와 묶음 칩, 요약·달별 막대·품목·자주 넣은 학교·
 * 가져간 업체와 근거 — 을 소유한다.
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { auctionOrganizationSchema } from "../../../resources/procurement/organization";
import { codeReferenceSchema } from "../../../values/code-reference";
import { eligibilityAreaSchema } from "../../../values/eligibility-area";
import { collectedResultsSchema, martBuildLineageSchema } from "../../../values/mart-lineage";
import { baseRelativeBidRateWireSchema, bidRateWireSchema } from "../../../values/rate";
import { firmPeriodSchema } from "./scope";

/** 이전 이름 상한이다. 상호를 여러 번 바꾼 업체도 2년에 몇 번을 넘지 않는다. */
export const maxFirmPreviousNames = 20;
/** 묶음 칩 상한이다. 넣은 공고 많은 순으로 자른다. */
export const maxFirmBundles = 30;
/** 자주 넣은 학교·가져간 업체는 상위 다섯이다(06 §6.3). */
export const maxFirmTopRows = 5;
/** 품목 줄 상한이다. 품목 분류 원자는 수십 개다. */
export const maxFirmItems = 100;
/** 2년 창의 달 수다. */
export const maxFirmMonths = 24;
/**
 * 품목 분류가 공고에 실리기 시작한 KST 달이다(ADR 0099 Consequences — 2026-09 개찰분부터). 이 달 앞의 공고는 품목을 세는 표본에 넣지 않는다 —
 * 넣으면 "모름"이 관측 공백을 업체의 성질처럼 부풀린다.
 */
export const firmItemsObservedFromMonth = "2026-09";

/**
 * 업체 이름이다. 실명이다 — eaT가 공개한 명단 업체를 그대로 보인다(PDR-0027 결정 6). 이름은 표시용이고 정체성은 `supplierPartyId`다(AGENTS 2).
 */
const firmNameSchema = z.string().min(1).max(512);

/**
 * 업체 머리다.
 *
 * - `name`: 그 업체의 가장 최근 명단 줄 상호다. 명단에 이름이 없던 업체는 null이다.
 * - `previousNames`: 업체 회차 mart 24달 안에서 관측한 다른 상호와 마지막으로 관측한 개찰 시각이다. 늦게 본 것부터다.
 * - `mainArea`: 주로 낸 지역이다(PDR-0027 결정 2 — 시군구를 가려 주는 공고 5건 이상, 한 시군구 90% 이상, 1·2순위 동률이 아님). 정하지
 *   못하면 null이다(AGENTS 3). 소재지가 아니다.
 * - `lastBidAt`: 업체 회차 mart에서 이 업체가 넣은 마지막 공고의 개찰 시각이다. 24달 안에 넣은 적이 없으면 null이다.
 *
 * 누가 우리 고객인지는 싣지 않는다(PDR-0027 결정 6, 06 공통).
 */
export const firmHeadSchema = z.strictObject({
  supplierPartyId: positiveBigintTextSchema,
  name: firmNameSchema.nullable(),
  previousNames: z.array(z.strictObject({ name: firmNameSchema, lastSeenAt: instantTextSchema })).max(maxFirmPreviousNames),
  mainArea: eligibilityAreaSchema.nullable(),
  lastBidAt: instantTextSchema.nullable(),
}).meta({ id: "FirmHead" });

/**
 * 묶음 칩 하나다. 그 기간 이 업체가 넣은 공고를 (낙찰 방식, 하한율)로 나눈 것이고 넣은 공고 많은 순이다. 하한율이나 낙찰 방식을 관측하지
 * 못한 공고는 그 칸이 null인 묶음이다.
 */
export const firmBundleSchema = z.strictObject({
  awardMethod: codeReferenceSchema.nullable(),
  floorRate: bidRateWireSchema.nullable(),
  auctionCount: nonNegativeCountSchema,
}).meta({ id: "FirmBundle" });

/**
 * 이번 응답이 실제로 센 범위다. 요청이 축을 보내지 않고 `most-entered`면 서버가 고른 묶음이 여기 실린다. null인 축은 거르지 않은 축이다.
 * `widened`는 요청이 기간을 보내지 않았는데 12달에 넣은 공고가 없어 2년으로 연 것이다(06 §6.3).
 */
export const firmScopeSchema = z.strictObject({
  period: firmPeriodSchema,
  awardMethod: codeReferenceSchema.nullable(),
  floorRate: bidRateWireSchema.nullable(),
  widened: z.boolean(),
}).meta({ id: "FirmScope" });

/**
 * 결과 갈래별 공고 수다. 판정은 업체 회차 mart가 eaT 결과 상태로 한 번 정한 것이다(ADR 0099 결정 2).
 * `aboveFloor`·`belowFloor`는 다른 업체가 낙찰한 공고에서 이 업체 값이 하한선 위·아래인 것, `notAwarded`는 낙찰 결정이 없는 공고,
 * `unknown`은 하한선을 가를 근거를 관측하지 못한 공고다.
 */
export const firmResultCountsSchema = z.strictObject({
  awarded: nonNegativeCountSchema,
  aboveFloor: nonNegativeCountSchema,
  belowFloor: nonNegativeCountSchema,
  notAwarded: nonNegativeCountSchema,
  unknown: nonNegativeCountSchema,
}).meta({ id: "FirmResultCounts" });

/**
 * 요약이다. 가운데 값은 아래쪽 가운데(`percentile_disc(0.5)`)라 늘 실제 공고 하나의 값이다 — 학교 상세 요약과 같은 정의다.
 *
 * - `auctionCount`: 넣은 공고 수(한 공고에 여러 번 내도 하나).
 * - `wonBidRate`: 이 업체가 낙찰한 공고에서 이 업체 값(기초금액 대비 %)의 가운데다. 표본은 그 값을 아는 낙찰 공고 수다.
 * - `participants`: 넣은 공고의 명단 업체 수 가운데다.
 */
export const firmSummarySchema = z.strictObject({
  auctionCount: nonNegativeCountSchema,
  results: firmResultCountsSchema,
  wonBidRate: z.strictObject({ median: baseRelativeBidRateWireSchema.nullable(), sampleCount: nonNegativeCountSchema }),
  participants: z.strictObject({ median: nonNegativeCountSchema.nullable(), sampleCount: nonNegativeCountSchema }),
}).meta({ id: "FirmSummary" });

/** 달 하나의 넣은 공고와 낙찰이다. 창의 모든 달을 오래된 달부터 싣고 넣은 공고가 없는 달은 0이다. */
export const firmMonthSchema = z.strictObject({
  month: kstMonthTextSchema,
  auctionCount: nonNegativeCountSchema,
  wonCount: nonNegativeCountSchema,
}).meta({ id: "FirmMonth" });

/**
 * 품목 비율이다. `firmItemsObservedFromMonth` 뒤에 개찰한 공고만 센다. 품목이 하나로 정해지지 않은 공고는 `item`이 null인 줄(모름)이다.
 * `sampleCount`가 센 공고 수다.
 */
export const firmItemsSchema = z.strictObject({
  observedFromMonth: kstMonthTextSchema,
  sampleCount: nonNegativeCountSchema,
  rows: z.array(z.strictObject({ item: codeReferenceSchema.nullable(), auctionCount: nonNegativeCountSchema })).max(maxFirmItems),
}).meta({ id: "FirmItems" });

/** 가져간 업체 줄의 낙찰 값 가운데가 늘어놓는 늦은 낙찰 값의 상한이다. */
export const maxFirmWinnerLatestRates = 3;

/**
 * 자주 넣은 학교 한 줄이다. 넣은 공고 많은 순, 같으면 낙찰 많은 순, 그다음 기관 id 순이다.
 *
 * - `lastOpenedAt`: 같은 범위에서 이 업체가 그 학교 공고에 넣은 마지막 개찰 시각이다. `include=top-details`로 부를 때만 싣는다(#1118).
 */
export const firmTopOrganizationSchema = z.strictObject({
  organization: auctionOrganizationSchema,
  auctionCount: nonNegativeCountSchema,
  wonCount: nonNegativeCountSchema,
  lastOpenedAt: instantTextSchema.optional(),
}).meta({ id: "FirmTopOrganization" });

/**
 * 가져간 업체가 이 업체가 넣은 공고에서 딴 낙찰 값(기초금액 대비 %)이다. 같은 범위 전체에서 센다 — 넣은 공고 한 쪽에서 세면 줄이 잘린 업체는
 * 일부만 보고 가운데를 낸다(#1118).
 *
 * - `median`: 아래쪽 가운데(`percentile_disc(0.5)`)라 늘 실제 공고 하나의 값이다. 요약 `wonBidRate`와 같은 정의다. 표본이 없으면 null이다.
 * - `sampleCount`: 낙찰 값을 아는 공고 수다. 가져간 공고 수보다 작을 수 있다.
 * - `latest`: 낙찰 값을 아는 공고를 늦은 개찰부터 셋까지다. 표본이 적어 가운데가 뜻을 잃을 때 화면이 값을 그대로 늘어놓는 재료다.
 */
export const firmWinnerAwardedBidRateSchema = z.strictObject({
  median: baseRelativeBidRateWireSchema.nullable(),
  sampleCount: nonNegativeCountSchema,
  latest: z.array(baseRelativeBidRateWireSchema).max(maxFirmWinnerLatestRates),
}).meta({ id: "FirmWinnerAwardedBidRate" });

/**
 * 이 업체가 넣은 공고를 가져간 다른 업체 한 줄이다. 실명이다(PDR-0027 결정 6). 가져간 공고 많은 순, 그다음 업체 id 순이다. 이 업체 자신은
 * 넣지 않는다. `awardedBidRate`는 `include=top-details`로 부를 때만 싣는다(#1118).
 */
export const firmTopWinnerSchema = z.strictObject({
  supplierPartyId: positiveBigintTextSchema,
  name: firmNameSchema.nullable(),
  auctionCount: nonNegativeCountSchema,
  awardedBidRate: firmWinnerAwardedBidRateSchema.optional(),
}).meta({ id: "FirmTopWinner" });

/**
 * 계정 이용권이 없어 업체 조회를 열지 않는다(ADR 0099 결정 6, 넣을 공고의 `no-pass`와 같은 어휘). 화면은 `업체 조회 없음`을 그린다.
 */
export const firmNoPassSchema = z.strictObject({ state: z.literal("no-pass") }).meta({ id: "FirmNoPass" });

/**
 * 업체 하나의 머리와 보는 범위 안의 요약·달별 막대·품목·자주 넣은 학교·가져간 업체다.
 *
 * 근거(AGENTS 7): 산출 시각, 창, 업체 회차 mart build 계보, 주로 낸 지역을 정한 참가제한지역 회차 mart build 계보. 업체 회차 mart 활성 build가
 * 아직 없으면 `meta.lineage.buildId`가 null이고 머리 이름만 있다 — 화면은 `아직 계산 전이에요`를 그린다.
 */
export const firmProfileReadySchema = z.strictObject({
  state: z.literal("ready"),
  firm: firmHeadSchema,
  scope: firmScopeSchema,
  bundles: z.array(firmBundleSchema).max(maxFirmBundles),
  summary: firmSummarySchema,
  months: z.array(firmMonthSchema).max(maxFirmMonths),
  items: firmItemsSchema,
  topOrganizations: z.array(firmTopOrganizationSchema).max(maxFirmTopRows),
  topWinners: z.array(firmTopWinnerSchema).max(maxFirmTopRows),
  meta: z.strictObject({
    asOf: instantTextSchema,
    window: z.strictObject({ fromMonth: kstMonthTextSchema, throughMonth: kstMonthTextSchema }),
    lineage: martBuildLineageSchema,
    mainAreaLineage: martBuildLineageSchema,
    /** 숫자가 담은 결과 수집의 범위다. `include=collected`를 보낸 요청에만 있고, 활성 build가 없으면 null이다(ADR 0141). */
    collected: collectedResultsSchema.nullable().optional(),
  }),
}).meta({ id: "FirmProfileReady" });

export const firmProfileV1ResponseSchema = z.discriminatedUnion("state", [firmProfileReadySchema, firmNoPassSchema])
  .meta({ id: "FirmProfileV1Response" });

export type FirmProfileReadyWire = z.infer<typeof firmProfileReadySchema>;
export type FirmProfileV1Response = z.infer<typeof firmProfileV1ResponseSchema>;

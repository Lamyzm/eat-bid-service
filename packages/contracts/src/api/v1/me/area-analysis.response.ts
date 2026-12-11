/**
 * @module 책임: 심화 분석(참가제한지역 하나 × 하한율 하나의 개찰 공고 장부와 그 지역 업체별 결과 셈)의 공개 응답을 소유한다.
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { eligibilityAreaSchema } from "../../../values/eligibility-area";
import { bidRateWireSchema } from "../../../values/rate";
import { auctionLedgerRowSchema, maxAuctionLedgerRows } from "./auction-ledger.response";

/**
 * 지역 장부 한 줄이다. 공고 × 이 사업장이라 줄 규칙·값은 사업장별 장부(#307)와 같다 — 같은 공고가 학교·공고 상세와 같은 값이 된다.
 * eatbid 값 칸은 싣지 않는다. 이 화면은 그 칸을 쓰지 않고, 남의 공고까지 학습 값을 읽을 까닭이 없다.
 */
export const areaAnalysisRowSchema = auctionLedgerRowSchema
  .omit({ eatbid: true, eligibilityAreas: true, withinBusinessArea: true, sourceRosterSize: true }).meta({ id: "AreaAnalysisRow" });

/**
 * 지역 업체 하나의 셈이다. 칸 다섯은 결과 화면의 상태 다섯과 같은 규칙으로 센 공고 수라 합이 `submitted`다. 이름은 eaT 명단에서
 * 관측한 업체명이고 정체성이 아니다(AGENTS 2) — 정체성은 `supplierPartyId`다.
 */
export const areaAnalysisFirmSchema = z.strictObject({
  supplierPartyId: positiveBigintTextSchema,
  label: z.string().min(1).max(200).nullable(),
  /** 이 사업장의 원본 업체인가. 표 순위 밖이어도 이 줄은 늘 싣는다. */
  mine: z.boolean(),
  submitted: nonNegativeCountSchema,
  won: nonNegativeCountSchema,
  above: nonNegativeCountSchema,
  below: nonNegativeCountSchema,
  failed: nonNegativeCountSchema,
  unknown: nonNegativeCountSchema,
}).meta({ id: "AreaAnalysisFirm" });

/** 업체 표에 싣는 업체 수다(넣은 공고 많은 순). 이 사업장은 순위 밖이어도 한 줄 더 싣는다. */
export const maxAreaAnalysisFirms = 20;

/** 고르개에 싣는 지역 수의 상한이다. 한 업체가 창 안에 넣은 참가제한 코드가 이보다 많을 일은 실측에 없다. */
export const maxAreaAnalysisSubmittedAreas = 50;

/**
 * 이 사업장이 창 안에 넣은 그 하한율 공고에 붙은 참가제한지역 하나와 넣은 공고 수다. 고르개는 이 목록만 보인다 — 한 번도 넣지 않은
 * 지역은 이 사업장에게 견줄 자리가 아니다.
 */
export const areaAnalysisSubmittedAreaSchema = z.strictObject({
  value: eligibilityAreaSchema,
  submitted: nonNegativeCountSchema,
}).meta({ id: "AreaAnalysisSubmittedArea" });

/**
 * 심화 분석 한 장이다. 지표의 근거를 함께 싣는다(AGENTS 7) — 창, 계산 판, 산출 시각, 읽은 회차 요약 build, 고른 하한율과 지역.
 * `area`가 null이면 지역을 고를 수 없었다는 뜻이고(원본 업체로 이어지지 않았거나 창 안에 넣은 공고가 없음) 줄도 없다.
 */
export const areaAnalysisV1ResponseSchema = z.strictObject({
  asOf: instantTextSchema,
  calculationVersion: z.string().min(1).max(32),
  window: z.strictObject({ fromMonth: kstMonthTextSchema, throughMonth: kstMonthTextSchema }),
  floorRate: bidRateWireSchema,
  basis: z.strictObject({ roundSummaryBuildId: positiveBigintTextSchema.nullable() }),
  business: z.strictObject({ businessId: positiveBigintTextSchema, linked: z.boolean() }),
  area: z.strictObject({
    value: eligibilityAreaSchema,
    /** `request`는 요청이 고른 지역, `most-submitted`는 요청이 비워 이 사업장이 창 안에 가장 많이 넣은 시군구 지역을 고른 것이다. */
    chosenBy: z.enum(["request", "most-submitted"]),
  }).nullable(),
  counts: z.strictObject({
    rows: nonNegativeCountSchema,
    awarded: nonNegativeCountSchema,
    failed: nonNegativeCountSchema,
    undetermined: nonNegativeCountSchema,
  }),
  rows: z.array(areaAnalysisRowSchema).max(maxAuctionLedgerRows),
  firms: z.array(areaAnalysisFirmSchema).max(maxAreaAnalysisFirms + 1),
  /** 넣은 공고 많은 순(같으면 코드 id 순)이다. 원본 업체로 이어지지 않았거나 넣은 공고가 없으면 비어 있다. */
  submittedAreas: z.array(areaAnalysisSubmittedAreaSchema).max(maxAreaAnalysisSubmittedAreas),
}).meta({ id: "AreaAnalysisV1Response" });

export type AreaAnalysisV1Response = z.output<typeof areaAnalysisV1ResponseSchema>;
export type AreaAnalysisRowWire = z.output<typeof areaAnalysisRowSchema>;
export type AreaAnalysisFirmWire = z.output<typeof areaAnalysisFirmSchema>;
export type AreaAnalysisSubmittedAreaWire = z.output<typeof areaAnalysisSubmittedAreaSchema>;

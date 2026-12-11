/**
 * @module 책임: 심화 분석(참가제한지역 하나 × 하한율 하나의 개찰 공고 장부와 그 지역 업체별 결과 셈)의 공개 응답을 소유한다.
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { eligibilityAreaSchema } from "../../../values/eligibility-area";
import { firmNameStateSchema } from "../../../values/firm-name-state";
import { bidRateWireSchema } from "../../../values/rate";
import { auctionLedgerRowSchema, maxAuctionLedgerRows } from "./auction-ledger.response";

/**
 * 지역 장부 한 줄이다. 공고 × 이 사업장이라 줄 규칙·값은 사업장별 장부(#307)와 같다 — 같은 공고가 학교·공고 상세와 같은 값이 된다.
 * eatbid 값 칸은 싣지 않는다. 이 화면은 그 칸을 쓰지 않고, 남의 공고까지 학습 값을 읽을 까닭이 없다.
 */
export const areaAnalysisRowSchema = auctionLedgerRowSchema.omit({ eatbid: true }).meta({ id: "AreaAnalysisRow" });

/**
 * 지역 업체 하나의 셈이다. 칸 다섯은 결과 화면의 상태 다섯과 같은 규칙으로 센 공고 수라 합이 `submitted`다. 이름은 eaT 명단에서
 * 관측한 업체명이고 정체성이 아니다(AGENTS 2) — 정체성은 `supplierPartyId`다.
 */
export const areaAnalysisFirmSchema = z.strictObject({
  // 정정 요청으로 닫은 업체와 이용권 없는 계정이 보는 다른 업체는 셈은 남기고 ID와 이름을 비운다(#681).
  supplierPartyId: positiveBigintTextSchema.nullable(),
  label: z.string().min(1).max(200).nullable(),
  nameState: firmNameStateSchema.optional(),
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

/** 마감 전 공고 표에 싣는 공고 수다(마감 이른 순). 넘치면 `totalCount`가 말한다. */
export const maxAreaAnalysisOpenAuctions = 50;

/**
 * 이 지역의 마감 전 공고 하나다. 하한율이 분석과 같은 공고만 싣는다. 학교 이름은 기관 코드에 매달린 관측 라벨이고 정체성이 아니다
 * (AGENTS 2).
 */
export const areaAnalysisOpenAuctionSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  organization: z.strictObject({
    organizationId: positiveBigintTextSchema,
    label: z.string().min(1).max(200).nullable(),
  }),
  displayBidNo: z.string().min(1).max(64).nullable(),
  title: z.string().min(1).max(500).nullable(),
  /** 마감 시각이다. 원천이 아직 내지 않았으면 null이다. */
  closesAt: instantTextSchema.nullable(),
}).meta({ id: "AreaAnalysisOpenAuction" });

/**
 * 공고 하나에 참여한 업체 수의 가운데 값이다. 명단이 관측되고 한 곳 이상이 넣은 회차만 센다 — 명단을 모르는 회차의 0은 "아무도 안
 * 넣음"이 아니라 모름이다(AGENTS 3). 가운데 값은 아래쪽 가운데(`percentile_disc(0.5)`)라 늘 실제 회차 하나의 수다.
 */
export const areaAnalysisParticipantsSchema = z.strictObject({
  median: nonNegativeCountSchema.nullable(),
  /** 가운데 값을 센 회차 수다. 0이면 `median`이 null이다. */
  rosterRounds: nonNegativeCountSchema,
}).meta({ id: "AreaAnalysisParticipants" });

/**
 * 지역 둘러보기(`include=explore`)에만 싣는 재료다(#757). 수는 모두 분석과 같은 창·하한율·제한지역 정확 일치 회차(재공고 포함)로 센다.
 */
export const areaAnalysisExploreSchema = z.strictObject({
  /**
   * 같은 시도(코드 앞 두 자리 — 이 체계의 소스 형식 사실이고 행정 시도 코드와 같다고 보지 않는다, AGENTS 6)의 시군구 지역 가운데 공고
   * 수 순위다. 공고가 한 건 이상인 시군구만 센다. 같은 수는 같은 순위다. 시도 전체 코드이거나 이 지역 공고가 0건이면 null이다.
   */
  sidoRank: z.strictObject({
    areaCount: nonNegativeCountSchema,
    position: nonNegativeCountSchema,
  }).nullable(),
  participants: areaAnalysisParticipantsSchema,
  /**
   * 이 사업장이 창 안에 가장 많이 넣은 시군구 지역의 같은 두 숫자다. 원본 업체로 이어지지 않았거나, 넣은 지역이 없거나, 지금 보는 지역이
   * 바로 그 지역이면 null이다(같은 숫자를 두 번 싣지 않는다).
   */
  mostSubmitted: z.strictObject({
    value: eligibilityAreaSchema,
    auctionCount: nonNegativeCountSchema,
    participants: areaAnalysisParticipantsSchema,
  }).nullable(),
  /** 지금 열려 있는 공고다. 수는 지금 수라 창이 없다. */
  openAuctions: z.strictObject({
    totalCount: nonNegativeCountSchema,
    rows: z.array(areaAnalysisOpenAuctionSchema).max(maxAreaAnalysisOpenAuctions),
  }),
}).meta({ id: "AreaAnalysisExplore" });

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
  /** `include=explore`면 줄마다 낙찰 업체(`winner`)를 싣는다. */
  rows: z.array(areaAnalysisRowSchema).max(maxAuctionLedgerRows),
  /**
   * 넣은 공고 많은 순이다. `include=explore`면 이 창에 낙찰 1건 이상인 업체만 낙찰 수 순으로 싣고, 이 사업장 줄은 낙찰 0건이어도
   * 맨 앞이다(PDR-0027 결정 3).
   */
  firms: z.array(areaAnalysisFirmSchema).max(maxAreaAnalysisFirms + 1),
  /** 넣은 공고 많은 순(같으면 코드 id 순)이다. 원본 업체로 이어지지 않았거나 넣은 공고가 없으면 비어 있다. */
  submittedAreas: z.array(areaAnalysisSubmittedAreaSchema).max(maxAreaAnalysisSubmittedAreas),
  // `include=explore`로 부를 때만 싣는다. 옛 화면은 이 key를 모르므로 opt-in이다(응답 key 호환 검사).
  explore: areaAnalysisExploreSchema.optional(),
}).meta({ id: "AreaAnalysisV1Response" });

export type AreaAnalysisV1Response = z.output<typeof areaAnalysisV1ResponseSchema>;
export type AreaAnalysisRowWire = z.output<typeof areaAnalysisRowSchema>;
export type AreaAnalysisFirmWire = z.output<typeof areaAnalysisFirmSchema>;
export type AreaAnalysisSubmittedAreaWire = z.output<typeof areaAnalysisSubmittedAreaSchema>;
export type AreaAnalysisExploreWire = z.output<typeof areaAnalysisExploreSchema>;
export type AreaAnalysisOpenAuctionWire = z.output<typeof areaAnalysisOpenAuctionSchema>;

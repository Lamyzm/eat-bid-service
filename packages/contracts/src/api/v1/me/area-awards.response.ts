/**
 * @module 책임: 결과 화면 `내 지역 다른 공고`(사업장 참가제한지역의 지난 30일 낙찰 공고 중 내가 넣지 않은 것)의 공개 응답을 소유한다.
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { baseRelativeBidRateWireSchema } from "../../../values/rate";
import { eligibilityAreaSchema, maxEligibilityAreaSelection } from "../../../values/eligibility-area";
import { maxRegisteredBusinesses } from "./business.resource";

/** 한 쪽의 줄 수다. 성수기 30일 한 시도 묶음이 1천 건 안팎이라 쪽으로 끊는다(04-results §4.3). */
export const myAreaAwardsPageSize = 30;

/** 한 공고가 싣는 참가제한지역 코드 수의 상한이다. 광주는 다섯 구 코드를 나란히 붙여 연다 — 실측 최대 58개(`maxEligibilityAreaSelection` 설명). */
const maxRoundEligibilityAreas = 100;

/**
 * 사업장 지역 하나다. `inUse`가 거짓이면 eaT가 지금 공고에 쓰지 않는 옛 코드다(광주/전체·전남/전체처럼 `전남광주/전체`로 바뀐 묶음) —
 * 그 코드만 가진 사업장은 이 목록에 줄이 들어올 수 없다. eaT 코드 체계가 유효기간을 주지 않아 서버가 최근 공고 관측으로 가린다.
 */
export const myAreaAwardsAreaSchema = z.strictObject({
  area: eligibilityAreaSchema,
  inUse: z.boolean(),
}).meta({ id: "MyAreaAwardsArea" });

/**
 * 낙찰 공고 한 줄이다. 결과는 장부와 같은 판정(관측된 낙찰 결정 우선, 없으면 하한 위 최저와 단독입찰 규칙)이 낙찰로 본 회차만 싣는다.
 * - `eligibilityAreas`는 그 공고의 참가제한지역 코드 전부다(내 지역만이 아니다).
 * - `winner`는 낙찰 업체다. 하한 위 최저를 둘 이상이 같은 값으로 내 누가 땄는지 가릴 수 없으면 null이다. 이름은 그 업체의 가장 최근 명단
 *   줄 라벨이며 표시용이다(AGENTS 2). 고객 업체가 낙찰했어도 실명으로 싣는다 — 숨기는 것은 고객 배정뿐이다.
 * - `participantCount`는 명단의 업체 수다(한 업체의 여러 줄은 하나).
 * - `awardedRate`는 낙찰 값의 기초금액 대비 %다. 예정가격이 관측되지 않아 옮길 수 없으면 null이다.
 */
export const myAreaAwardRowSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  openedAt: instantTextSchema,
  organization: z.strictObject({
    organizationId: positiveBigintTextSchema,
    label: z.string().min(1).max(200).nullable(),
  }),
  displayBidNo: z.string().min(1).max(64).nullable(),
  title: z.string().min(1).max(500).nullable(),
  eligibilityAreas: z.array(eligibilityAreaSchema).max(maxRoundEligibilityAreas),
  winner: z.strictObject({
    supplierPartyId: positiveBigintTextSchema,
    name: z.string().min(1).max(512).nullable(),
  }).nullable(),
  participantCount: nonNegativeCountSchema,
  awardedRate: baseRelativeBidRateWireSchema.nullable(),
}).meta({ id: "MyAreaAwardRow" });

/**
 * 내 지역 다른 공고 한 쪽이다. `total`은 이 목록 질의의 총수라 화면 주인공 숫자다 — 심화 분석의 mart 지역 숫자와 같지 않을 수 있다
 * (관측된 낙찰 결정·산출 시각 기준 대 장부 계산·수집 반영 기준, ADR 0106 결정 5).
 *
 * - `period`는 개찰 KST 날짜 기준 창이다(양끝 포함, 끝은 오늘). 아직 개찰하지 않은 회차는 들지 않는다.
 * - `businesses`는 고른 사업장의 지역 출처다. 모두 `unset`이면 지역이 없어 줄도 없다.
 * - 근거(AGENTS 7): 산출 시각, 계산 판, 읽은 회차 요약 build.
 */
export const myAreaAwardsV1ResponseSchema = z.strictObject({
  period: z.strictObject({ fromDate: kstDateTextSchema, throughDate: kstDateTextSchema }),
  businesses: z.array(z.strictObject({
    businessId: positiveBigintTextSchema,
    areaSource: z.enum(["past-bids", "operator", "unset"]),
  })).max(maxRegisteredBusinesses),
  areas: z.array(myAreaAwardsAreaSchema).max(maxEligibilityAreaSelection),
  total: nonNegativeCountSchema,
  rows: z.array(myAreaAwardRowSchema).max(myAreaAwardsPageSize),
  nextCursor: positiveBigintTextSchema.nullable(),
  meta: z.strictObject({
    asOf: instantTextSchema,
    calculationVersion: z.string().min(1).max(32),
    roundSummaryBuildId: positiveBigintTextSchema.nullable(),
  }),
}).meta({ id: "MyAreaAwardsV1Response" });

export type MyAreaAwardRowWire = z.output<typeof myAreaAwardRowSchema>;
export type MyAreaAwardsV1Response = z.output<typeof myAreaAwardsV1ResponseSchema>;

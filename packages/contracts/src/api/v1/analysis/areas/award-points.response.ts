/**
 * @module 책임: 참가제한지역 하나의 지난 낙찰 점 응답 — 점 줄, 조건 칸마다 "바꾸면 남는 건수", 읽은 mart build 계보와 기간 — 을 소유한다.
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../../atoms/count";
import { positiveBigintTextSchema } from "../../../../atoms/identifier";
import { instantTextSchema } from "../../../../atoms/instant";
import { martBuildLineageSchema } from "../../../../values/mart-lineage";
import { moneyWireSchema } from "../../../../values/money";
import { bidRateWireSchema, percentagePointDifferenceWireSchema } from "../../../../values/rate";

/** 미리 고른 기간이다. mart가 줄을 12달까지만 싣고 요약도 12달·6달이라 같은 두 기간만 받는다(ADR 0121). */
export const AWARD_POINT_PERIODS = ["12m", "6m"] as const;
export const awardPointPeriodSchema = z.enum(AWARD_POINT_PERIODS).meta({ id: "AwardPointPeriod" });

/** 사용자가 끈 조건이다. 끈 조건도 기준 값은 함께 보내야 "켜면 남는 건수"를 셀 수 있다. */
export const AWARD_POINT_CONDITIONS = ["floor-rate", "base-amount"] as const;
export const awardPointConditionSchema = z.enum(AWARD_POINT_CONDITIONS).meta({ id: "AwardPointCondition" });

/**
 * 한 번에 싣는 점의 상한이다. 양산시 1년이 700건 안팎이고 성수기 큰 시군구도 수천 건 안이다. 넘으면 개찰 늦은 순으로 자르고
 * `meta.sampleCount`가 전체 수를 말한다 — 화면은 둘이 다르면 잘렸다고 말할 수 있다.
 */
export const maxAwardPoints = 5_000;

/**
 * 낙찰 공고 하나다. 하한선과의 차이는 기초금액 대비 낙찰 값 − 하한선(%p)이고 mart가 한 번 센 값이다 — 화면은 다시 빼지 않는다.
 * `organizationId`는 이 공고를 낸 기관이라 공고 상세가 "이 학교 점"을 진하게 그린다. 하한율·기초금액은 관측하지 못했으면 null이다.
 */
export const awardPointSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  organizationId: positiveBigintTextSchema,
  openedAt: instantTextSchema,
  aboveFloorPp: percentagePointDifferenceWireSchema,
  baseAmount: moneyWireSchema.nullable(),
  floorRate: bidRateWireSchema.nullable(),
}).meta({ id: "AwardPoint" });

/**
 * 조건 판의 칸 옆 숫자다. 판이 한 줄 목록 꼴이라 숫자는 **그 칸을 바꾸면 남는 건수**(`ifToggled`)다(PDR-0032 결정 13, 08 §8.6) —
 * 넣을 공고의 "그 칸에 걸리는 공고 수"와 뜻이 달라 화면이 두 숫자를 서로 바꿔 계산하지 않도록 서버가 센다.
 *
 * - `periods`: 기간마다, 다른 조건은 지금 그대로 둔 건수다. 지금 고른 기간의 건수는 `meta.sampleCount`와 같다.
 * - `floorRate`·`baseAmount`: 요청이 그 조건의 기준 값을 보냈을 때만 있다. `applied`는 지금 켜져 있는지, `ifToggled`는 그 칸 하나만
 *   뒤집었을 때 남는 건수다. 기초금액은 기준 값의 0.5배~2배(양끝 포함)이고 그 범위를 함께 싣는다 — 화면이 배수를 다시 곱하지 않는다.
 */
export const awardPointFacetsSchema = z.strictObject({
  periods: z.array(z.strictObject({ period: awardPointPeriodSchema, count: nonNegativeCountSchema })).length(AWARD_POINT_PERIODS.length),
  floorRate: z.strictObject({
    value: bidRateWireSchema,
    applied: z.boolean(),
    ifToggled: nonNegativeCountSchema,
  }).nullable(),
  baseAmount: z.strictObject({
    min: moneyWireSchema,
    max: moneyWireSchema,
    applied: z.boolean(),
    ifToggled: nonNegativeCountSchema,
  }).nullable(),
}).meta({ id: "AwardPointFacets" });

/**
 * 지역 하나의 지난 낙찰 점이다. 원천은 활성 참가제한지역 회차 mart(`eligibility_round`) 한 build이고, 기간은 그 build의 기준 시각(KST
 * 날짜)까지 거슬러 N달이다 — 미리 센 지역 요약과 같은 경계라 화면마다 건수가 어긋나지 않는다. 활성 build가 아직 없으면 점이 없고 계보와
 * 기간이 null이다(오류가 아니라 파생물이 아직 없는 상태).
 *
 * 근거(AGENTS 7): build 계보(계산 판·원천 릴리스·산출 시각·지역 체계), 기간, 표본 수.
 */
export const awardPointsV1ResponseSchema = z.strictObject({
  points: z.array(awardPointSchema).max(maxAwardPoints),
  facets: awardPointFacetsSchema,
  meta: z.strictObject({
    lineage: martBuildLineageSchema,
    period: z.strictObject({
      period: awardPointPeriodSchema,
      fromKst: kstDateTextSchema,
      throughKst: kstDateTextSchema,
    }).nullable(),
    /** 지금 조건에 걸리는 낙찰 공고 전체 수다. `points`가 상한에서 잘렸으면 그보다 크다. */
    sampleCount: nonNegativeCountSchema,
  }),
}).meta({ id: "AwardPointsV1Response" });

export type AwardPointPeriod = z.infer<typeof awardPointPeriodSchema>;
export type AwardPointCondition = z.infer<typeof awardPointConditionSchema>;
export type AwardPointWire = z.infer<typeof awardPointSchema>;
export type AwardPointsV1Response = z.infer<typeof awardPointsV1ResponseSchema>;

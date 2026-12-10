/**
 * @module 책임: 운영자가 확인 대상 업체의 다시 계산한 성적(달별 재생 숫자·결론 표지·영업 준비 판정)을 읽을 때 받는 공개 표현을 소유한다(#444).
 *
 * 숫자는 mart `value_model_score`의 활성 build에서 온다. 달마다 학습 값(K2)을 냈으면 그 값, 아니면 계산식 값(B0)을 eatbid 값으로 고른다 —
 * 운영자 업체 장부의 "학습 값, 없으면 계산식 값"과 같은 규칙이다. 판정은 서버가 한 번 내린다. 화면이 같은 규칙을 다시 짓지 않는다.
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { canonicalDecimalTextSchema } from "../../../atoms/decimal";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { moneyWireSchema } from "../../../values/money";

/** 한 값으로 그달 공고를 다시 굴린 숫자다. `expectedWins`는 공고마다 낙찰 확률의 합(평균이라면 딸 건수)이다. */
const valueCheckReplaySchema = z.strictObject({
  replayWins: nonNegativeCountSchema,
  replayAmount: moneyWireSchema,
  expectedWins: canonicalDecimalTextSchema,
});

export const valueCheckScoreMonthSchema = z.strictObject({
  month: kstMonthTextSchema,
  // 업체가 그달 실제로 넣은 하한 90% 공고 수다. 두 값 모두 이 공고들만 센다.
  auctionCount: nonNegativeCountSchema,
  actual: valueCheckReplaySchema,
  eatbid: z.discriminatedUnion("state", [
    valueCheckReplaySchema.safeExtend({
      state: z.literal("value"),
      kind: z.enum(["learned", "formula"]),
      // B0는 상수표 버전, K2는 값 규칙 버전과 모형 sha256 앞 12자리다(ADR 0090 결정 4).
      modelVersion: z.string().min(1).max(48),
    }),
    // 그달 기억 공고가 모자라거나 모형이 없어 어느 값도 내지 못했다. 판정에 넣지 않는다.
    z.strictObject({ state: z.literal("none"), reason: z.literal("not-computed") }),
  ]),
}).meta({ id: "ValueCheckScoreMonth" });

/**
 * 결론 표지다(#465 채점 기준). `beats`·`falls-short`는 금액 기대 차이의 95% 구간이 0을 가로지르지 않을 때만이고, `similar`는 그 안이거나
 * 기대와 재생이 반대일 때, `not-yet`은 넣은 공고가 있는 달 셋·공고 70건이 안 될 때다.
 */
export const valueCheckVerdictSchema = z.strictObject({
  mark: z.enum(["beats", "similar", "falls-short", "not-yet"]),
  months: nonNegativeCountSchema,
  auctions: nonNegativeCountSchema,
}).meta({ id: "ValueCheckVerdict" });

/** 영업 준비 규칙(점검 보고서 4절)이다. 운영자 칸에만 쓴다 — 결론 표지와 다르게 나올 수 있다. */
export const valueCheckSalesReadinessSchema = z.strictObject({
  readiness: z.enum(["works", "not-working", "undecided"]),
  // 모델 기대 낙찰 ÷ 실제 기대 낙찰, 소수 둘째 자리다. 실제 기대가 0이면 없다.
  multiplier: canonicalDecimalTextSchema.nullable(),
}).meta({ id: "ValueCheckSalesReadiness" });

export const valueCheckScoreV1ResponseSchema = z.strictObject({
  valueCheckTargetId: positiveBigintTextSchema,
  asOf: instantTextSchema,
  score: z.discriminatedUnion("kind", [
    // 활성 성적에 이 대상 줄이 아직 없다. 상태(대기·계산 중·실패)는 확인 대상 목록이 말한다.
    z.strictObject({ kind: z.literal("none") }),
    z.strictObject({
      kind: z.literal("scored"),
      // 근거(AGENTS 7): 성적 build, 계산 버전, 계산 시각.
      buildId: positiveBigintTextSchema,
      calculationVersion: z.string().min(1).max(32),
      computedAt: instantTextSchema,
      verdict: valueCheckVerdictSchema,
      salesReadiness: valueCheckSalesReadinessSchema,
      // 개찰 달 순이다. 재생은 지난 12달이다.
      months: z.array(valueCheckScoreMonthSchema).max(24),
    }),
  ]),
}).meta({ id: "ValueCheckScoreV1Response" });

export type ValueCheckScoreMonth = z.infer<typeof valueCheckScoreMonthSchema>;
export type ValueCheckVerdict = z.infer<typeof valueCheckVerdictSchema>;
export type ValueCheckScoreV1Response = z.infer<typeof valueCheckScoreV1ResponseSchema>;

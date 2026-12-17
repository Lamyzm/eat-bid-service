/**
 * @module 책임: 운영자가 확인 대상 업체의 다시 계산한 성적(달별 재생 숫자·결론 표지·영업 준비 판정, 요청하면 모델별 줄과 이번 달 선정)을
 * 읽을 때 받는 공개 표현을 소유한다(#444, #1041).
 *
 * 숫자는 mart `value_model_score`의 활성 build에서 온다. 기본 응답은 달마다 학습 값(K2)을 냈으면 그 값, 아니면 계산식 값(B0)을 eatbid 값으로
 * 고른다 — 옛 web이 읽는 꼴이라 그대로 둔다. `include=models`를 보내면 모델마다의 줄과 이번 달 선정, 선정 모델 기준 판정을 함께 싣는다.
 * 판정은 서버가 한 번 내린다. 화면이 같은 규칙을 다시 짓지 않는다.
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

/**
 * 성적을 보는 쪽이 고르는 응답 항목(opt-in)이다. 옛 server는 이 query를 읽지 않아 새 web이 보내도 깨지지 않고, 옛 web은 보내지 않으므로
 * 새 key를 받지 않는다.
 */
export const valueCheckScoreQuerySchema = z.strictObject({
  include: z.literal("models").optional(),
  // 볼 개찰 달 범위다(#1041). 둘 다 없으면 성적의 끝 달까지 지난 12달이다. 범위는 36달을 넘지 못한다(서버가 400으로 막는다).
  // 옛 server는 이 query를 읽지 않으므로 web은 server가 먼저 배포된 뒤에 보낸다.
  from: kstMonthTextSchema.optional(),
  to: kstMonthTextSchema.optional(),
}).meta({ id: "ValueCheckScoreQuery" });

/** 한 번에 보는 달 수의 상한이다. 재생 기간의 상한(3년)과 같다. */
export const maxValueCheckScoreMonths = 36;

/**
 * 값 모델 id다. 형식만 보는 불투명 글이다(ADR 0114 결정 1) — 모델이 늘어도 계약을 바꾸지 않게 enum으로 닫지 않는다. 순서는 응답 배열이
 * 정한다(등록부 차례).
 */
const valueModelIdTextSchema = z.string().regex(/^[a-z][a-z0-9-]{0,7}$/);

/**
 * 한 모델의 한 달이다. `none`의 이유는 mart 줄의 결과를 그대로 옮긴다 — 그 달 기억 공고가 문턱보다 적었거나(`below-memory-minimum`) 그 개찰
 * 달의 모형이 없다(`no-model`). 화면은 이유를 한 줄로 적어 "값이 없었다"와 "확인 안 했다"를 가른다.
 */
export const valueCheckModelMonthCellSchema = z.discriminatedUnion("state", [
  valueCheckReplaySchema.safeExtend({
    state: z.literal("value"),
    modelId: valueModelIdTextSchema,
    // B0·V6는 상수표 버전, K2는 값 규칙 버전과 모형 sha256 앞 12자리다(ADR 0090 결정 4).
    modelVersion: z.string().min(1).max(48),
  }),
  z.strictObject({
    state: z.literal("none"),
    modelId: valueModelIdTextSchema,
    reason: z.enum(["below-memory-minimum", "no-model"]),
  }),
]).meta({ id: "ValueCheckModelMonthCell" });

export const valueCheckModelMonthSchema = z.strictObject({
  month: kstMonthTextSchema,
  // 업체가 그달 실제로 넣은 하한 90% 공고 수다. 실제와 모든 모델이 이 공고들만 센다.
  auctionCount: nonNegativeCountSchema,
  actual: valueCheckReplaySchema,
  // 등록부 차례(K2·V6·B0)다. 그 달 재생이 적지 않은 모델은 줄이 없다.
  models: z.array(valueCheckModelMonthCellSchema).max(8),
}).meta({ id: "ValueCheckModelMonth" });

/**
 * 이번 달 선정이다(ADR 0124). 창 6달 모델별 재생 낙찰을 근거로 함께 낸다(AGENTS 7). 한 달이라도 값이 없던 모델의 창 낙찰은 null이다.
 * `few-records`는 창 6달에 세 모델 성적이 다 있지 않은 달이 있어 전국 1등을 받은 것이다.
 */
export const valueCheckModelSelectionSchema = z.strictObject({
  month: kstMonthTextSchema,
  modelId: valueModelIdTextSchema,
  reason: z.enum(["leader", "kept", "few-records"]),
  windowFrom: kstMonthTextSchema,
  windowTo: kstMonthTextSchema,
  windowAuctionCount: nonNegativeCountSchema,
  windowWins: z.array(z.strictObject({ modelId: valueModelIdTextSchema, replayWins: nonNegativeCountSchema.nullable() })).max(8),
  ruleVersion: z.string().min(1).max(32),
}).meta({ id: "ValueCheckModelSelection" });

/** `include=models`일 때만 싣는 모델별 성적이다. 판정은 이번 달 선정 모델 줄로 내린다(그 업체가 이번 달 받는 값이 그 모델이라서). */
export const valueCheckModelScoreSchema = z.strictObject({
  selection: valueCheckModelSelectionSchema,
  verdict: valueCheckVerdictSchema,
  salesReadiness: valueCheckSalesReadinessSchema,
  months: z.array(valueCheckModelMonthSchema).max(maxValueCheckScoreMonths),
}).meta({ id: "ValueCheckModelScore" });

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
      // 개찰 달 순이다. 기본은 지난 12달이고 `from`·`to`로 고른 범위다.
      months: z.array(valueCheckScoreMonthSchema).max(maxValueCheckScoreMonths),
      // `include=models`를 보냈을 때만 있다.
      models: valueCheckModelScoreSchema.optional(),
    }),
  ]),
}).meta({ id: "ValueCheckScoreV1Response" });

export type ValueCheckScoreMonth = z.infer<typeof valueCheckScoreMonthSchema>;
export type ValueCheckVerdict = z.infer<typeof valueCheckVerdictSchema>;
export type ValueCheckScoreQuery = z.output<typeof valueCheckScoreQuerySchema>;
export type ValueCheckModelMonthCell = z.infer<typeof valueCheckModelMonthCellSchema>;
export type ValueCheckModelMonth = z.infer<typeof valueCheckModelMonthSchema>;
export type ValueCheckModelScore = z.infer<typeof valueCheckModelScoreSchema>;
export type ValueCheckScoreV1Response = z.infer<typeof valueCheckScoreV1ResponseSchema>;

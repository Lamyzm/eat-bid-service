/**
 * @module 책임: 확인 대상 업체의 달별 재생 성적(모델 값 대 업체 실제 값)을 한 기간의 결론 표지(넘음·비슷·못 넘음·아직 모름)와 운영자 전용
 * 영업 준비 판정으로 접는 규칙을 소유한다. 표지 기준은 #465 채점 기준(2026-12-09 확정)이고, 영업 준비 규칙은 운영자 칸에만 쓴다(#444 판정).
 *
 * 판정은 기대(공고마다 낙찰 확률의 합)로 하고 재생은 방향 확인에만 쓴다 — 재생 한 번은 예정가격 추첨 한 번이라 작은 표본에서 운이 크다.
 * 달별 95% 구간을 기간 구간으로 합칠 때는 달마다 분산 ((high − low) / (2 × 1.96))²를 더한다. 달끼리 예정가격 추첨이 독립이고 차이가
 * 정규에 가깝다는 근사다. 통계 근사라 부동소수로 계산하고, 화면에 낼 금액·건수는 mart의 소수 문자열을 그대로 쓴다.
 */

import type { CanonicalDecimal, Money } from "@eatbid/domain";

const Z_95 = 1.96;

/** 석 달 70건(#465 Q4): 이보다 적게 넣은 업체는 판정하지 않는다. */
export const VERDICT_MIN_MONTHS = 3;
export const VERDICT_MIN_AUCTIONS = 70;

/** 재생 낙찰이 모델·실제 양쪽 다 이만큼 쌓이면 기대와 재생이 반대일 때 재생을 따를 수 있다(#465 "수백 건 이상"). */
export const REPLAY_TRUSTED_WINS = 200;

/** 영업 준비 규칙의 문턱이다. 표지와 다르며 운영자 칸에만 나간다. */
export const SALES_WORKS_MULTIPLIER = 1.3;
export const SALES_NOT_WORKING_MULTIPLIER = 1.15;
export const SALES_MIN_AUCTIONS = 200;
export const SALES_MIN_ACTIVE_MONTHS = 6;
export const SALES_ACTIVE_MONTH_AUCTIONS = 10;

/** 통계 구간이다(95%). 정규 근사의 산물이라 exact decimal이 아니라 부동소수다. 음수가 될 수 있다. */
export interface StatisticInterval {
  readonly low: number;
  readonly high: number;
}

/** 한 값으로 그달 공고를 다시 굴린 숫자다. */
export interface ReplayFigures {
  /** 공고마다 낙찰 확률의 합(평균이라면 딸 건수)이다. */
  readonly expectedWins: CanonicalDecimal;
  readonly replayWins: number;
  readonly expectedAmount: Money;
  readonly replayAmount: Money;
}

/** 한 달의 재생 성적이다. mart `value_model_score`에서 그달 고른 모델(`outcome = computed`) 줄 하나에 대응한다. */
export interface ValueCheckMonth {
  readonly auctionCount: number;
  readonly model: ReplayFigures;
  readonly actual: ReplayFigures;
  /** (모델 − 실제) 기대 낙찰 건수의 95% 구간이다. */
  readonly winsDifference: StatisticInterval;
  /** (모델 − 실제) 기대 낙찰 금액(원)의 95% 구간이다. */
  readonly amountDifference: StatisticInterval;
}

export type ValueCheckMark = "beats" | "similar" | "falls-short" | "not-yet";

/** 기간 구간이다. 0을 가로지르지 않을 때만 넘음·못 넘음이다. */
export interface DifferenceInterval {
  readonly estimate: number;
  readonly low: number;
  readonly high: number;
}

export interface ValueCheckVerdict {
  readonly mark: ValueCheckMark;
  readonly months: number;
  readonly auctions: number;
  /** 금액(주 지표) 구간이다. 판정에 쓴 근거라 운영자 도움말이 그대로 인용한다. */
  readonly amount: DifferenceInterval | null;
  /** 건수(참고) 구간이다. */
  readonly wins: DifferenceInterval | null;
  /** 기대와 재생이 반대 방향이었는지다. 작은 표본이면 이 때문에 '비슷'이 된다. */
  readonly replayDisagrees: boolean;
}

export type SalesReadiness = "works" | "not-working" | "undecided";

export interface SalesReadinessVerdict {
  readonly readiness: SalesReadiness;
  /** 모델 기대 낙찰 ÷ 실제 기대 낙찰이다. 실제 기대가 0이면 계산하지 않는다. */
  readonly multiplier: number | null;
  readonly z: number | null;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/** 달별 95% 구간을 기간 구간 하나로 합친다(모듈 설명의 분산 합 근사). */
export function combineMonthlyIntervals(
  months: readonly { readonly estimate: number; readonly low: number; readonly high: number }[],
): DifferenceInterval {
  const estimate = sum(months.map((month) => month.estimate));
  const variance = sum(months.map((month) => ((month.high - month.low) / (2 * Z_95)) ** 2));
  const half = Z_95 * Math.sqrt(variance);
  return { estimate, low: estimate - half, high: estimate + half };
}

function direction(value: number): -1 | 0 | 1 {
  if (value > 0) return 1;
  if (value < 0) return -1;
  return 0;
}

function intervalMark(interval: DifferenceInterval): "beats" | "similar" | "falls-short" {
  if (interval.low > 0) return "beats";
  if (interval.high < 0) return "falls-short";
  return "similar";
}

function amountInterval(months: readonly ValueCheckMonth[]): DifferenceInterval {
  return combineMonthlyIntervals(
    months.map((month) => ({
      estimate: Number(month.model.expectedAmount.amount) - Number(month.actual.expectedAmount.amount),
      ...month.amountDifference,
    })),
  );
}

function winsInterval(months: readonly ValueCheckMonth[]): DifferenceInterval {
  return combineMonthlyIntervals(
    months.map((month) => ({
      estimate: Number(month.model.expectedWins) - Number(month.actual.expectedWins),
      ...month.winsDifference,
    })),
  );
}

/**
 * 기간의 결론 표지를 낸다. 순서가 판정이다: 표본 문턱 → 금액 기대 구간 → 재생 방향 확인.
 * 재생이 기대와 반대이면 '비슷'으로 물린다. 재생 낙찰이 양쪽 다 충분히 쌓였고 재생 차이도 운 폭 밖일 때만 재생 방향을 따른다(#465 Q5).
 * #465 Q1의 둘째 비교선(단순 규칙 평소−1.2%p도 넘어야)은 엔진이 그 숫자를 내지 않아 아직 판정에 없다.
 */
export function decideValueCheckVerdict(allMonths: readonly ValueCheckMonth[]): ValueCheckVerdict {
  // 넣은 공고가 없는 달은 석 달에 세지 않는다. 빈 달은 기간만 늘릴 뿐 판정의 근거가 아니다.
  const months = allMonths.filter((month) => month.auctionCount > 0);
  const auctions = sum(months.map((month) => month.auctionCount));
  if (months.length < VERDICT_MIN_MONTHS || auctions < VERDICT_MIN_AUCTIONS) {
    return { mark: "not-yet", months: months.length, auctions, amount: null, wins: null, replayDisagrees: false };
  }
  const amount = amountInterval(months);
  const wins = winsInterval(months);
  const replayDifference = sum(
    months.map((month) => Number(month.model.replayAmount.amount) - Number(month.actual.replayAmount.amount)),
  );
  const replayDirection = direction(replayDifference);
  const expectedDirection = direction(amount.estimate);
  const replayDisagrees = replayDirection !== 0 && expectedDirection !== 0 && replayDirection !== expectedDirection;
  const replayTrusted =
    sum(months.map((month) => month.model.replayWins)) >= REPLAY_TRUSTED_WINS
    && sum(months.map((month) => month.actual.replayWins)) >= REPLAY_TRUSTED_WINS;
  // 재생도 95% 운 구간 밖이어야 넘음·못 넘음이다(#465 Q6). 재생 한 번의 운 폭은 기대 구간과 같은 반폭으로 본다 — 같은 공고·같은 추첨
  // 분산이다. 재생이 그 폭 안이면 방향이 반대여도 '비슷'이다.
  const halfWidth = (amount.high - amount.low) / 2;
  const replayClear = Math.abs(replayDifference) > halfWidth;

  let mark: ValueCheckMark = intervalMark(amount);
  if (replayDisagrees) {
    mark = replayTrusted && replayClear ? (replayDirection > 0 ? "beats" : "falls-short") : "similar";
  }
  return { mark, months: months.length, auctions, amount, wins, replayDisagrees };
}

/**
 * 영업 준비 규칙이다(운영자 칸 전용, 점검 보고서 4절). 기대 낙찰 건수 배수와 z로 먹힘·안 먹힘을 가르고, 표본이 모자라거나 배수가
 * 사이에 있으면 판단하지 않는다. 표지와 다르게 나올 수 있는 것이 정상이다 — 이 규칙은 "팔 만한가"를, 표지는 "실제보다 나은가"를 묻는다.
 */
export function decideSalesReadiness(months: readonly ValueCheckMonth[]): SalesReadinessVerdict {
  const auctions = sum(months.map((month) => month.auctionCount));
  const activeMonths = months.filter((month) => month.auctionCount >= SALES_ACTIVE_MONTH_AUCTIONS).length;
  const model = sum(months.map((month) => Number(month.model.expectedWins)));
  const actual = sum(months.map((month) => Number(month.actual.expectedWins)));
  const multiplier = actual > 0 ? model / actual : null;
  const wins = months.length > 0 ? winsInterval(months) : null;
  const standardError = wins ? (wins.high - wins.low) / (2 * Z_95) : 0;
  const z = wins && standardError > 0 ? wins.estimate / standardError : null;

  // 표본 문턱이 먼저다. 표본이 모자라면 배수가 낮아도 '안 먹힘'이라 하지 않는다 — 운으로 낮게 나온 업체를 영업에서 빼지 않으려는 것이다.
  if (auctions < SALES_MIN_AUCTIONS || activeMonths < SALES_MIN_ACTIVE_MONTHS) {
    return { readiness: "undecided", multiplier, z };
  }
  if (multiplier !== null && multiplier < SALES_NOT_WORKING_MULTIPLIER) return { readiness: "not-working", multiplier, z };
  if (multiplier !== null && multiplier >= SALES_WORKS_MULTIPLIER && z !== null && z >= Z_95) {
    return { readiness: "works", multiplier, z };
  }
  return { readiness: "undecided", multiplier, z };
}

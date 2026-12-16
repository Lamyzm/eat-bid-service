/**
 * @module 책임: 값 모델 V6의 계산 — 업체 자기 지난 공고의 B0 곡선을 기초금액 대역 × 예상 참여 수 대역 칸마다 따로 모으고, 두 단계로
 * 업체 전체 곡선 쪽으로 당겨 공고마다 배수 하나를 고르는 일을 소유한다(ADR 0122).
 *
 * B0(`market-position-pick.ts`)와 파일을 나눈 이유는 바뀌는 이유가 다르기 때문이다. B0는 업체·달마다 값 하나이고 고객 값 경로가
 * 쓴다. V6는 공고 특징으로 칸을 나누고 시장 참여 수 집계를 함께 읽으며, 아직 성적을 매기는 데만 쓴다. 곡선 한 공고분의 정의는 B0와
 * 같다(내 값 x로 낙찰 = 예정가격 비율이 (x보다 엄격히 낮은 경쟁 최댓값, x] 안에 뽑힘).
 *
 * 부동소수 연산 순서는 실험실 동결본(`methods_segment.py`·`shelf/features.py`)과 같게 둔다. 같은 기대의 격자 두 칸은 낮은 배수를
 * 고르는데, 덧셈 순서가 다르면 마지막 자리 차이로 다른 칸이 이길 수 있어 대조 시험이 실험실 성적을 이 계산의 근거로 삼지 못한다.
 */
import type { Money } from "@eatbid/domain";

import {
  cumulativeAt,
  gridOf,
  multipleText,
  type CandidateMultiples,
  type FloorRelativeRatio,
  type PlannedRatioDistribution,
} from "./market-position-pick";
import type { SegmentPositionPickMethod } from "./segment-position-pick-table";

/**
 * 예상 참여 수를 고를 무리 표지다. 어댑터가 숫자 ID 묶음(구매기관 번호, 참가제한지역·공고지역 코드 값 번호 묶음)에서 만든 비교용
 * 표지이고, 저장하거나 화면에 내지 않는다. 값이 없는 공고끼리도 한 무리다 — 실험실이 빈 값을 한 무리로 센 것과 같게 둔다.
 */
export interface ParticipationKeys {
  readonly organization: string;
  readonly eligibilityArea: string;
  readonly location: string;
}

/** 칸을 정하는 공고 특징이다. 모두 입찰 시점(공고 게시)에 공개되는 값이다(AGENTS 8). */
export interface SegmentTraits {
  /** 관측되지 않았으면 `null`이고 "기초금액 모름" 대역 하나로 모인다. 가장 낮은 대역으로 떨어뜨리지 않는다. */
  readonly baseAmount: Money | null;
  readonly participation: ParticipationKeys;
}

/** 업체가 넣은 지난 공고 한 건이다. 경쟁 투찰은 그 업체의 투찰을 뺀 배치다(B0 `MarketRound`와 같은 정의). */
export interface SegmentRound {
  readonly competitorRatios: readonly FloorRelativeRatio[];
  readonly traits: SegmentTraits;
}

/** 무리 하나의 공고 수와 그 공고들의 투찰 수 합이다. 투찰 0건 공고도 공고 수에 든다. */
export interface ParticipationGroup {
  readonly rounds: number;
  readonly bids: number;
}

/** 같은 창·같은 하한율 전국 공고의 참여 수 집계다. 업체와 무관해 같은 달이면 모든 업체가 같은 표를 본다. */
export interface ParticipationTable {
  readonly organization: ReadonlyMap<string, ParticipationGroup>;
  readonly eligibilityArea: ReadonlyMap<string, ParticipationGroup>;
  readonly location: ReadonlyMap<string, ParticipationGroup>;
  readonly overall: ParticipationGroup;
}

export type ParticipationSource = "organization" | "eligibility-area" | "location" | "overall";

/** 대상 공고 하나의 V6 결정이다. */
export interface SegmentPick {
  /** 소수 넷째 자리 배수 문자열이다. 금액은 B0와 같은 식(`positionAmount`)으로 바꾼다. */
  readonly multiple: string;
  /** 기초금액 대역 번호(0부터, 경계 표 순)다. 기초금액을 모르면 `null`이다. */
  readonly baseBand: number | null;
  readonly participantBand: number;
  readonly expectedParticipants: number;
  readonly participationSource: ParticipationSource;
  /** 같은 칸에 든 업체 지난 공고 수와 같은 기초금액 대역의 지난 공고 수다. 축소 전 표본 크기다. */
  readonly cellRounds: number;
  readonly baseBandRounds: number;
  /**
   * 고를 때의 공고당 기대 낙찰이다. 고른 자료로 잰 값이라 낙관적이어서 공개 응답에 싣지 않는다 — 실험실과 같은 답을 내는지
   * 대조하는 데만 쓴다.
   */
  readonly inSampleExpectedWinsPerRound: number;
}

/** 금액을 원 단위 정수(소수 둘째까지 보존한 금액의 정수부)와 비교한다. 대역 경계가 원 단위라 소수부는 경계에 걸리지 않는다. */
function baseBandOf(baseAmount: Money | null, edges: readonly bigint[]): number | null {
  if (baseAmount === null) return null;
  const [integer = "0", fraction = ""] = baseAmount.amount.split(".");
  const cents = BigInt(integer) * 100n + BigInt(fraction.padEnd(2, "0").slice(0, 2));
  let band = 0;
  while (band < edges.length && cents >= edges[band]! * 100n) band += 1;
  return band;
}

function participantBandOf(expected: number, edges: readonly number[]): number {
  let band = 0;
  while (band < edges.length && expected >= edges[band]!) band += 1;
  return band;
}

/**
 * 공고 하나의 예상 참여 수다. 같은 기관 → 같은 참가제한지역 → 같은 공고지역 → 전체 평균 순으로, 공고 수가 문턱 이상인 첫 무리를
 * 쓴다. 지난 공고에도 같은 표를 쓴다 — 지난 공고 자신이 평균에 들어가지만 칸 이름표에만 쓰여 허용한다(실험실과 같다).
 */
export function expectedParticipantsOf(
  keys: ParticipationKeys,
  table: ParticipationTable,
  minimumRounds: number,
): { readonly value: number; readonly source: ParticipationSource } {
  const tiers: readonly [ParticipationSource, ParticipationGroup | undefined][] = [
    ["organization", table.organization.get(keys.organization)],
    ["eligibility-area", table.eligibilityArea.get(keys.eligibilityArea)],
    ["location", table.location.get(keys.location)],
  ];
  for (const [source, group] of tiers) {
    if (group !== undefined && group.rounds >= minimumRounds) return { value: group.bids / group.rounds, source };
  }
  return { value: table.overall.bids / table.overall.rounds, source: "overall" };
}

/** 하한 기준 비율 문자열(소수 여덟째 고정)을 1e-8 단위 정수로 읽는다. 격자 비교를 정수로 해야 실험실과 경계가 같다. */
function ratioUnits(ratio: FloorRelativeRatio): number {
  const [integer = "0", fraction = ""] = ratio.split(".");
  return Number(integer) * 1e8 + Number(fraction);
}

/**
 * 공고 한 건의 격자 곡선: 격자 칸마다 F(x) − F(x보다 엄격히 낮은 경쟁 최댓값)이다. 경쟁 투찰을 오름차순으로 걸으며 바로 앞 투찰과의
 * 누적분포 차를 그 투찰이 처음 앞서는 격자 칸에 쌓고 누적한다 — 실험실 `firm_round_curves`와 같은 연산 순서다.
 */
function roundCurve(
  round: SegmentRound,
  gridUnits: readonly number[],
  gridCdf: readonly number[],
  distribution: PlannedRatioDistribution,
): Float64Array {
  const size = gridUnits.length;
  const bucket = new Float64Array(size + 1);
  const bids = round.competitorRatios.map((ratio) => ({ units: ratioUnits(ratio), value: Number(ratio) }))
    .sort((left, right) => left.units - right.units);
  let previous = 0;
  let k = 0;
  for (const bid of bids) {
    while (k < size && gridUnits[k]! <= bid.units) k += 1;
    const current = cumulativeAt(distribution, bid.value);
    bucket[k] = bucket[k]! + (current - previous);
    previous = current;
  }
  const curve = new Float64Array(size);
  let below = 0;
  for (let g = 0; g < size; g += 1) {
    below += bucket[g]!;
    curve[g] = gridCdf[g]! - below;
  }
  return curve;
}

function addInto(total: Float64Array, curve: Float64Array): void {
  for (let g = 0; g < total.length; g += 1) total[g] = total[g]! + curve[g]!;
}

/** 같은 값이면 낮은 배수(앞 칸)를 고른다 — numpy argmax와 같은 순서다. */
function argmax(curve: Float64Array): number {
  let best = 0;
  for (let g = 1; g < curve.length; g += 1) if (curve[g]! > curve[best]!) best = g;
  return best;
}

/**
 * 대상 공고마다 V6 배수를 고른다. 업체 지난 공고가 없으면 고를 수 없어 던진다 — 최소 공고 수 문턱은 호출자(B0와 같은 70)가 본다.
 *
 * 칸 곡선 = Σ(칸 공고 곡선) + k_inner × 대역 평균 곡선, 대역 평균 = (Σ 대역 공고 곡선 + k_outer × 업체 평균) ÷ (대역 공고 수 + k_outer).
 * 칸에 공고가 없으면 대역 평균, 대역에도 없으면 업체 평균(= B0 곡선)이 된다.
 */
export function pickSegmentMultiples(input: {
  readonly rounds: readonly SegmentRound[];
  readonly targets: readonly SegmentTraits[];
  readonly participation: ParticipationTable;
  readonly method: SegmentPositionPickMethod;
  readonly candidates: CandidateMultiples;
  readonly distribution: PlannedRatioDistribution;
}): readonly SegmentPick[] {
  const { method, distribution } = input;
  if (input.rounds.length === 0) throw new RangeError("V6는 업체 지난 공고가 있어야 고를 수 있다");
  if (input.participation.overall.rounds === 0) throw new RangeError("V6는 같은 창의 시장 참여 수 집계가 있어야 고를 수 있다");
  const grid = gridOf(input.candidates);
  const gridUnits = grid.map((value) => value * 10000);
  const gridCdf = grid.map((value) => cumulativeAt(distribution, value / 10000));
  const size = grid.length;

  const curves = input.rounds.map((round) => roundCurve(round, gridUnits, gridCdf, distribution));
  const labelOf = (traits: SegmentTraits) => {
    const participants = expectedParticipantsOf(traits.participation, input.participation, method.participationMinimumRounds);
    return {
      base: baseBandOf(traits.baseAmount, method.baseAmountEdgesWon),
      participant: participantBandOf(participants.value, method.expectedParticipantEdges),
      participants,
    };
  };
  const roundLabels = input.rounds.map((round) => labelOf(round.traits));

  const total = new Float64Array(size);
  for (const curve of curves) addInto(total, curve);
  const meanAll = total.map((value) => value / curves.length);

  const outerMeans = new Map<number | null, { readonly mean: Float64Array; readonly rounds: number }>();
  const outerMeanOf = (base: number | null) => {
    const cached = outerMeans.get(base);
    if (cached !== undefined) return cached;
    const sum = new Float64Array(size);
    let rounds = 0;
    roundLabels.forEach((label, index) => {
      if (label.base !== base) return;
      addInto(sum, curves[index]!);
      rounds += 1;
    });
    const mean = new Float64Array(size);
    for (let g = 0; g < size; g += 1) mean[g] = (sum[g]! + method.outerShrinkage * meanAll[g]!) / (rounds + method.outerShrinkage);
    const entry = { mean, rounds };
    outerMeans.set(base, entry);
    return entry;
  };

  const cells = new Map<string, SegmentPick>();
  return input.targets.map((target) => {
    const label = labelOf(target);
    const cellKey = `${label.base}|${label.participant}`;
    const cached = cells.get(cellKey);
    if (cached !== undefined) {
      return { ...cached, expectedParticipants: label.participants.value, participationSource: label.participants.source };
    }
    const outer = outerMeanOf(label.base);
    const curve = new Float64Array(size);
    let cellRounds = 0;
    roundLabels.forEach((roundLabel, index) => {
      if (roundLabel.base !== label.base || roundLabel.participant !== label.participant) return;
      addInto(curve, curves[index]!);
      cellRounds += 1;
    });
    for (let g = 0; g < size; g += 1) curve[g] = curve[g]! + method.innerShrinkage * outer.mean[g]!;
    const best = argmax(curve);
    const pick: SegmentPick = {
      multiple: multipleText(grid[best]!),
      baseBand: label.base,
      participantBand: label.participant,
      expectedParticipants: label.participants.value,
      participationSource: label.participants.source,
      cellRounds,
      baseBandRounds: outer.rounds,
      inSampleExpectedWinsPerRound: curve[best]! / (cellRounds + method.innerShrinkage),
    };
    cells.set(cellKey, pick);
    return pick;
  });
}

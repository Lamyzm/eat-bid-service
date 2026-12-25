/**
 * @module 책임: 이미 배정한 값들 위에 한 장을 더 넣을 때 낙찰 기대가 가장 많이 느는 배수 칸을 하나 고르는 계산을 소유한다(ADR 0142, #1347).
 *
 * 연구의 자리 나누기 계산과 식·덧셈 순서·동점 처리를 같게 둔다. 식을 고치면 연구와 견준 낙찰 배수가 이 값의 근거가 되지 못한다.
 * 칸 단위는 0.0001이다(10000 = 하한 기준액의 1배).
 */
import { cumulativeAt, type MarketRound, type PlannedRatioDistribution } from "../../../domain/market-position-pick";
import { MARKET_POSITION_PICK } from "../../../domain/market-position-pick-table";
import { PLANNED_RATIO_DISTRIBUTION } from "../../../domain/planned-ratio-distribution-table";

/** 다음 값을 찾는 칸 범위 `[from, to]`다. 연구가 채점한 격자와 같다. */
export const SPLIT_CELLS = { from: 9800, to: 10200 } as const;

/** 기대 낙찰 확률을 적는 소수 자릿수다. */
export const WIN_RATIO_DIGITS = 8;

const CELL_COUNT = SPLIT_CELLS.to - SPLIT_CELLS.from + 1;

/** 지난 회차가 없을 때 이미 배정한 값의 바깥으로 넓혀 갈 간격이다. 전국 규칙 배수의 눈금(0.0005)과 같다. */
const OUTWARD_STEP = 5;

/**
 * 기준 업체 하나의 지난 회차로 다음 칸을 고른다. 칸의 이득은 바로 아래 값에만 달린 몫과 바로 위 값에만 달린 몫으로 나뉘므로 회차를 훑는 합을
 * (아래 값, 칸)과 (위 값, 칸)마다 한 번만 계산해 다시 쓴다. 공고 수백 건을 한 요청에서 배정해도 다른 요청을 오래 막지 않기 위해서다.
 * 회차는 받은 순서대로 더한다.
 */
export class SplitGain {
  private readonly ratios: readonly Float64Array[];
  private readonly columns = new Map<number, Float64Array>();
  /** 아래 값(없으면 null)마다 칸별 새 칸의 몫이다. 아직 계산하지 않은 칸은 NaN이다. */
  private readonly ownSums = new Map<number | null, Float64Array>();
  /** 위 값마다, 바로 아래에 이 칸이 놓였을 때 위 값이 잃는 구간의 합이다. 아직 계산하지 않은 칸은 NaN이다. */
  private readonly aboveSums = new Map<number, Float64Array>();

  constructor(rounds: readonly MarketRound[], private readonly distribution: PlannedRatioDistribution) {
    this.ratios = rounds.map((round) => Float64Array.from(round.competitorRatios, Number).sort());
  }

  /** `taken`은 이미 배정한 칸(순서 무관)이다. 막히지 않은 칸 가운데 이득이 가장 크고, 같으면 낮은 칸이다. 고를 칸이 없으면 null이다. */
  next(taken: readonly number[], blocked: (cell: number) => boolean): number | null {
    const sorted = [...new Set(taken)].sort((left, right) => left - right);
    const gains = this.gainsAround(sorted);
    // 금액 겹침은 정수 곱셈이라 이긴 칸에서만 본다. 겹치면 그 칸을 빼고 다시 고른다.
    for (;;) {
      let best = -1;
      let bestGain = Number.NEGATIVE_INFINITY;
      for (let index = 0; index < gains.length; index += 1) {
        if (gains[index]! > bestGain) {
          best = index;
          bestGain = gains[index]!;
        }
      }
      if (best === -1) return null;
      if (!blocked(SPLIT_CELLS.from + best)) return SPLIT_CELLS.from + best;
      gains[best] = Number.NEGATIVE_INFINITY;
    }
  }

  /** 지난 회차 수다. */
  get roundCount(): number {
    return this.ratios.length;
  }

  /** 이 칸을 `others`(같은 계정이 함께 낸 칸)와 함께 넣었을 때, 이 칸이 따내는 회차당 평균 확률(0~1)이다. 회차가 없으면 null이다. */
  winRatio(cell: number, others: readonly number[]): number | null {
    if (this.ratios.length === 0) return null;
    const lower = others.filter((other) => other < cell);
    const lowCdf = lower.length === 0 ? 0 : this.cdf(Math.max(...lower));
    return (this.ratios.length * this.cdf(cell) - sumOfMax(this.column(cell), lowCdf)) / this.ratios.length;
  }

  /** 칸마다의 이득이다. 이미 배정한 칸은 음의 무한대다. */
  private gainsAround(sorted: readonly number[]): Float64Array {
    const gains = new Float64Array(CELL_COUNT).fill(Number.NEGATIVE_INFINITY);
    for (let gap = 0; gap <= sorted.length; gap += 1) {
      const low = sorted[gap - 1] ?? null;
      const high = sorted[gap] ?? null;
      const own = sumsOf(this.ownSums, low);
      const above = high === null ? null : sumsOf(this.aboveSums, high);
      // 위 값이 지금 얻는 몫이다. 새 칸이 끼면 그만큼 준다.
      const lowCdf = low === null ? 0 : this.cdf(low);
      const aboveBefore = high === null ? 0 : sumOfMax(this.column(high), lowCdf);
      const from = low === null ? SPLIT_CELLS.from : Math.max(SPLIT_CELLS.from, low + 1);
      const to = high === null ? SPLIT_CELLS.to : Math.min(SPLIT_CELLS.to, high - 1);
      for (let cell = from; cell <= to; cell += 1) {
        const index = cell - SPLIT_CELLS.from;
        if (Number.isNaN(own[index]!)) own[index] = this.ratios.length * this.cdf(cell) - sumOfMax(this.column(cell), lowCdf);
        if (above === null) {
          gains[index] = own[index]!;
          continue;
        }
        if (Number.isNaN(above[index]!)) above[index] = sumOfMax(this.column(high!), this.cdf(cell));
        gains[index] = own[index]! + (aboveBefore - above[index]!);
      }
    }
    return gains;
  }

  private cdf(cell: number): number {
    return cumulativeAt(this.distribution, cell / 10000);
  }

  /** 회차마다 이 칸보다 엄격히 낮은 경쟁 투찰 가운데 가장 높은 것의 누적확률이다. 없으면 0이다. */
  private column(cell: number): Float64Array {
    const known = this.columns.get(cell);
    if (known !== undefined) return known;
    const ratio = cell / 10000;
    const column = Float64Array.from(this.ratios, (sorted) => {
      let low = 0;
      let high = sorted.length;
      while (low < high) {
        const middle = (low + high) >> 1;
        if (sorted[middle]! < ratio) low = middle + 1;
        else high = middle;
      }
      return low === 0 ? 0 : cumulativeAt(this.distribution, sorted[low - 1]!);
    });
    this.columns.set(cell, column);
    return column;
  }
}

function sumsOf<Key>(memo: Map<Key, Float64Array>, key: Key): Float64Array {
  const known = memo.get(key);
  if (known !== undefined) return known;
  const sums = new Float64Array(CELL_COUNT).fill(Number.NaN);
  memo.set(key, sums);
  return sums;
}

function sumOfMax(column: Float64Array, floor: number): number {
  let sum = 0;
  for (let index = 0; index < column.length; index += 1) {
    const value = column[index]!;
    sum += value > floor ? value : floor;
  }
  return sum;
}

/**
 * 견줄 지난 회차가 없을 때(기록이 부족한 사업장뿐인 계정)의 다음 칸이다. 이미 배정한 값 사이 가장 넓은 틈의 가운데이고, 끼울 틈이 없으면 맨 위 값
 * 바깥, 그다음 맨 아래 값 바깥으로 나간다. 근거가 되는 채점은 없고, 서로 다른 금액을 주는 것만 보장한다.
 */
export function widestGapCell(taken: readonly number[], blocked: (cell: number) => boolean): number | null {
  const sorted = [...new Set(taken)].sort((left, right) => left - right);
  const middles = sorted.slice(1)
    .map((high, index) => ({ width: high - sorted[index]!, cell: Math.floor((sorted[index]! + high) / 2) }))
    .filter((gap) => gap.width >= 2)
    .sort((left, right) => right.width - left.width || left.cell - right.cell);
  const top = sorted.at(-1) ?? 10000;
  const bottom = sorted[0] ?? 10000;
  const outward: number[] = [];
  for (let cell = top + OUTWARD_STEP; cell <= SPLIT_CELLS.to; cell += OUTWARD_STEP) outward.push(cell);
  for (let cell = bottom - OUTWARD_STEP; cell >= SPLIT_CELLS.from; cell -= OUTWARD_STEP) outward.push(cell);
  return [...middles.map((gap) => gap.cell), ...outward].find((cell) => !blocked(cell)) ?? null;
}

/** 개찰 달과 공고 번호를 아는 회차다. 더하는 순서를 이 둘로 정한다. */
export interface DatedMarketRound extends MarketRound {
  readonly auctionAttemptId: bigint;
  readonly openedMonthKst: string;
}

/**
 * 업체 하나의 회차로 만든 다음 값 계산이다. 이번 달 맞춤과 같은 최소 공고 수에 못 미치면 null이다. 회차는 (개찰 달, 공고 번호) 순으로 더한다 — 연구와 덧셈
 * 순서가 같아야 같은 칸이 이긴다. 앞으로 넣을 공고와 이미 넣은 공고가 이 함수 하나를 부른다.
 */
export function splitGainOf(rounds: readonly DatedMarketRound[]): SplitGain | null {
  if (rounds.length < MARKET_POSITION_PICK.minimumRounds) return null;
  const ordered = [...rounds].sort((left, right) =>
    left.openedMonthKst.localeCompare(right.openedMonthKst) || (left.auctionAttemptId < right.auctionAttemptId ? -1 : 1));
  return new SplitGain(ordered, PLANNED_RATIO_DISTRIBUTION);
}

/**
 * @module 책임: 이미 배정한 값들 위에 한 장을 더 넣을 때 낙찰 기대가 가장 많이 느는 배수 칸을 하나 고르는 계산을 소유한다(ADR 0140, #1347).
 *
 * 연구의 자리 나누기 계산과 식·덧셈 순서·동점 처리를 같게 둔다. 식을 고치면 연구와 견준 낙찰 배수가 이 값의 근거가 되지 못한다.
 * 칸 단위는 0.0001이다(10000 = 하한 기준액의 1배).
 */
import { cumulativeAt, type MarketRound, type PlannedRatioDistribution } from "../../../domain/market-position-pick";

/** 다음 값을 찾는 칸 범위 `[from, to]`다. 연구가 채점한 격자와 같다. */
export const SPLIT_CELLS = { from: 9800, to: 10200 } as const;

/** 지난 회차가 없을 때 이미 배정한 값의 바깥으로 넓혀 갈 간격이다. 전국 규칙 배수의 눈금(0.0005)과 같다. */
const OUTWARD_STEP = 5;

/**
 * 기준 업체 하나의 지난 회차로 다음 칸을 고른다. 이득은 칸 양옆의 이미 배정한 값에만 달려 있어 틈(아래 값, 위 값)마다 한 번 계산해 다시 쓴다 —
 * 첫 값만 다른 공고 수백 건이 같은 틈을 되풀이해 묻기 때문이다. 회차는 받은 순서대로 더한다.
 */
export class SplitGain {
  private readonly ratios: readonly Float64Array[];
  private readonly columns = new Map<number, Float64Array>();
  private readonly gaps = new Map<string, Float64Array>();

  constructor(rounds: readonly MarketRound[], private readonly distribution: PlannedRatioDistribution) {
    this.ratios = rounds.map((round) => Float64Array.from(round.competitorRatios, Number).sort());
  }

  /** `taken`은 이미 배정한 칸(순서 무관)이다. 막히지 않은 칸 가운데 이득이 가장 크고, 같으면 낮은 칸이다. 고를 칸이 없으면 null이다. */
  next(taken: readonly number[], blocked: (cell: number) => boolean): number | null {
    const sorted = [...new Set(taken)].sort((left, right) => left - right);
    let best: number | null = null;
    let bestGain = Number.NEGATIVE_INFINITY;
    let above = 0;
    for (let cell = SPLIT_CELLS.from; cell <= SPLIT_CELLS.to; cell += 1) {
      while (above < sorted.length && sorted[above]! < cell) above += 1;
      if (sorted[above] === cell) continue;
      const low = sorted[above - 1] ?? null;
      const gain = this.gapGains(low, sorted[above] ?? null)[cell - firstCellAbove(low)]!;
      // 금액 겹침은 정수 곱셈이라 이득이 더 큰 칸에서만 본다.
      if (gain > bestGain && !blocked(cell)) {
        best = cell;
        bestGain = gain;
      }
    }
    return best;
  }

  private gapGains(low: number | null, high: number | null): Float64Array {
    const key = `${low}|${high}`;
    const known = this.gaps.get(key);
    if (known !== undefined) return known;
    const from = firstCellAbove(low);
    const to = Math.min(SPLIT_CELLS.to, high === null ? SPLIT_CELLS.to : high - 1);
    const gains = new Float64Array(Math.max(0, to - from + 1));
    const lowCdf = low === null ? 0 : this.cdf(low);
    const highColumn = high === null ? null : this.column(high);
    // 위 값이 지금 얻는 몫이다. 새 칸이 끼면 그만큼 준다.
    const highBefore = highColumn === null ? 0 : sumOfMax(highColumn, lowCdf);
    for (let cell = from; cell <= to; cell += 1) {
      const cdf = this.cdf(cell);
      const own = this.ratios.length * cdf - sumOfMax(this.column(cell), lowCdf);
      gains[cell - from] = highColumn === null ? own : own + (highBefore - sumOfMax(highColumn, cdf));
    }
    this.gaps.set(key, gains);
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

/** 틈의 첫 칸이다. 이득 배열은 이 칸부터 담는다. */
function firstCellAbove(low: number | null): number {
  return low === null ? SPLIT_CELLS.from : Math.max(SPLIT_CELLS.from, low + 1);
}

function sumOfMax(column: Float64Array, floor: number): number {
  let sum = 0;
  for (let index = 0; index < column.length; index += 1) sum += Math.max(column[index]!, floor);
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

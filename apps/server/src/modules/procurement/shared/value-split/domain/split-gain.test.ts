import { describe, expect, test } from "bun:test";

import { cumulativeAt, type MarketRound } from "../../../domain/market-position-pick";
import { PLANNED_RATIO_DISTRIBUTION } from "../../../domain/planned-ratio-distribution-table";
import { SPLIT_CELLS, SplitGain, widestGapCell } from "./split-gain";

/** 연구의 자리 나누기 계산(`greedy_cells`)을 기억·틈 나누기 없이 그대로 옮긴 참조 구현이다. 제품 계산과 같은 칸을 골라야 한다. */
function referenceNext(ratios: readonly (readonly number[])[], chosen: readonly number[]): number {
  const F = (cell: number) => cumulativeAt(PLANNED_RATIO_DISTRIBUTION, cell / 10000);
  const below = ratios.map((round) => (cell: number) => {
    const under = round.filter((ratio) => ratio < cell / 10000);
    return under.length === 0 ? 0 : cumulativeAt(PLANNED_RATIO_DISTRIBUTION, Math.max(...under));
  });
  const taken = [...chosen].sort((left, right) => left - right);
  let best = -1;
  let bestGain = Number.NEGATIVE_INFINITY;
  for (let cell = SPLIT_CELLS.from; cell <= SPLIT_CELLS.to; cell += 1) {
    if (taken.includes(cell)) continue;
    const low = taken.filter((value) => value < cell).at(-1);
    const high = taken.find((value) => value > cell);
    const lowF = low === undefined ? 0 : F(low);
    const total = (work: (round: (cell: number) => number) => number) => below.reduce((sum, round) => sum + work(round), 0);
    const own = ratios.length * F(cell) - total((round) => Math.max(round(cell), lowF));
    const shrink = high === undefined ? 0
      : total((round) => Math.max(round(high), lowF)) - total((round) => Math.max(round(high), F(cell)));
    const gain = own + shrink;
    if (gain > bestGain) {
      best = cell;
      bestGain = gain;
    }
  }
  return best;
}

/** 씨앗으로 만든 합성 회차다. 하한 바로 위에 몰리고 일부는 하한 아래인 실제 투찰의 꼴만 흉내 낸다. */
function syntheticRounds(seed: number, count: number): MarketRound[] {
  let state = seed;
  const random = () => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) >>> 0;
    return state / 2 ** 32;
  };
  return Array.from({ length: count }, () => ({
    competitorRatios: Array.from({ length: Math.floor(random() * 25) }, () => String(0.975 + random() * random() * 0.06) as never),
  }) as unknown as MarketRound);
}

const numbers = (rounds: readonly MarketRound[]) => rounds.map((round) => round.competitorRatios.map(Number));

describe("기대 낙찰", () => {
  test("회차마다 예정가격이 바로 아래 값과 이 칸 사이에 올 확률의 평균이고, 함께 낸 값의 합은 다음 값을 더할 때마다 늘어난다", () => {
    const rounds = syntheticRounds(7, 60);
    const gain = new SplitGain(rounds, PLANNED_RATIO_DISTRIBUTION);
    const F = (ratio: number) => cumulativeAt(PLANNED_RATIO_DISTRIBUTION, ratio);
    const byHand = (cell: number, others: readonly number[]) => numbers(rounds).reduce((sum, round) => {
      const below = [...round, ...others.map((other) => other / 10000)].filter((ratio) => ratio < cell / 10000);
      return sum + F(cell / 10000) - (below.length === 0 ? 0 : F(Math.max(...below)));
    }, 0) / rounds.length;
    const chosen = [9956];
    let total = 0;
    for (let index = 0; index < 5; index += 1) {
      const ratios = chosen.map((cell) => gain.winRatio(cell, chosen)!);
      chosen.forEach((cell, at) => expect(ratios[at]!).toBeCloseTo(byHand(cell, chosen), 10));
      const sum = ratios.reduce((left, right) => left + right, 0);
      expect(sum).toBeGreaterThan(total);
      total = sum;
      chosen.push(gain.next(chosen, () => false)!);
    }
    expect(gain.roundCount).toBe(60);
    expect(new SplitGain([], PLANNED_RATIO_DISTRIBUTION).winRatio(9956, [])).toBeNull();
  });
});

describe("다음 값 칸", () => {
  test("첫 값에서 열 장까지 이어 고른 칸이 연구 계산과 모두 같다", () => {
    for (const [seed, first] of [[7, 9956], [11, 9800], [23, 10010], [31, 10200]] as const) {
      const rounds = syntheticRounds(seed, 60);
      const gain = new SplitGain(rounds, PLANNED_RATIO_DISTRIBUTION);
      const chosen: number[] = [first];
      const expected: number[] = [first];
      for (let index = 1; index < 10; index += 1) {
        expected.push(referenceNext(numbers(rounds), expected));
        chosen.push(gain.next(chosen, () => false)!);
      }
      expect(chosen).toEqual(expected);
    }
  });

  test("이미 배정한 칸의 순서를 바꿔 물어도 같은 칸이다", () => {
    const gain = new SplitGain(syntheticRounds(5, 40), PLANNED_RATIO_DISTRIBUTION);
    expect(gain.next([9900, 10020, 9960], () => false)).toBe(gain.next([10020, 9960, 9900], () => false));
  });

  test("이득이 가장 큰 칸이 막혀 있으면 막히지 않은 칸 가운데 이득이 가장 큰 칸이다", () => {
    const gain = new SplitGain(syntheticRounds(5, 40), PLANNED_RATIO_DISTRIBUTION);
    const best = gain.next([9956], () => false)!;
    const second = gain.next([9956], (cell) => cell === best)!;
    expect(second).not.toBe(best);
    expect(second).not.toBe(9956);
  });

  test("모든 칸이 막혔으면 고르지 않는다", () => {
    expect(new SplitGain(syntheticRounds(5, 10), PLANNED_RATIO_DISTRIBUTION).next([9956], () => true)).toBeNull();
  });
});

describe("지난 회차가 없을 때의 다음 칸", () => {
  test("이미 배정한 값 사이 가장 넓은 틈의 가운데이고 끼울 틈이 없으면 위 바깥, 막히면 아래 바깥이다", () => {
    expect(widestGapCell([9885, 9925, 10040], () => false)).toBe(9982);
    expect(widestGapCell([9925], () => false)).toBe(9930);
    expect(widestGapCell([9925], (cell) => cell > 9925)).toBe(9920);
  });
});

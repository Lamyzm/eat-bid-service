import { describe, expect, test } from "bun:test";

import {
  combineMonthlyIntervals,
  decideSalesReadiness,
  decideValueCheckVerdict,
  type ValueCheckMonth,
} from "./value-check-verdict";

/** 한 달 30건, 모델 기대 3건·실제 기대 2건, 금액 차이 구간을 주어진 값으로 둔 달이다. */
function month(overrides: Partial<ValueCheckMonth> = {}): ValueCheckMonth {
  return {
    auctionCount: 30,
    modelExpectedWins: "3.000000",
    actualExpectedWins: "2.000000",
    modelReplayWins: 3,
    actualReplayWins: 2,
    modelExpectedAmount: "30000000.00",
    actualExpectedAmount: "20000000.00",
    modelReplayAmount: "30000000.00",
    actualReplayAmount: "20000000.00",
    winsDifferenceLow: "0.000000",
    winsDifferenceHigh: "2.000000",
    amountDifferenceLow: "0.00",
    amountDifferenceHigh: "20000000.00",
    ...overrides,
  };
}

describe("달별 운 구간 합치기", () => {
  test("달마다 분산을 더해 기간 구간을 만들어 한 달보다 상대 폭이 좁아진다", () => {
    const combined = combineMonthlyIntervals([
      { estimate: 1, low: 0, high: 2 },
      { estimate: 1, low: 0, high: 2 },
      { estimate: 1, low: 0, high: 2 },
      { estimate: 1, low: 0, high: 2 },
    ]);
    expect(combined.estimate).toBe(4);
    // 반폭은 √4 × 1 = 2라 [2, 6]이다.
    expect(combined.low).toBeCloseTo(2, 9);
    expect(combined.high).toBeCloseTo(6, 9);
  });
});

describe("결론 표지(#465)", () => {
  test("석 달이 안 되거나 70건이 안 되면 판정하지 않고 아직 모름이다", () => {
    expect(decideValueCheckVerdict([month(), month()]).mark).toBe("not-yet");
    expect(decideValueCheckVerdict([month({ auctionCount: 20 }), month({ auctionCount: 20 }), month({ auctionCount: 20 })]).mark).toBe(
      "not-yet",
    );
  });

  test("금액 기대 구간이 0 위면 넘음, 0 아래면 못 넘음, 걸치면 비슷이다", () => {
    expect(decideValueCheckVerdict([month(), month(), month()]).mark).toBe("beats");

    const behind = month({
      modelExpectedAmount: "10000000.00",
      modelReplayAmount: "10000000.00",
      amountDifferenceLow: "-20000000.00",
      amountDifferenceHigh: "0.00",
    });
    expect(decideValueCheckVerdict([behind, behind, behind]).mark).toBe("falls-short");

    const wide = month({ amountDifferenceLow: "-40000000.00", amountDifferenceHigh: "60000000.00" });
    expect(decideValueCheckVerdict([wide, wide, wide]).mark).toBe("similar");
  });

  test("기대는 넘는데 재생이 반대이고 재생 낙찰이 적으면 비슷으로 물린다", () => {
    const flipped = month({ modelReplayAmount: "10000000.00", actualReplayAmount: "30000000.00", modelReplayWins: 1, actualReplayWins: 3 });
    const verdict = decideValueCheckVerdict([flipped, flipped, flipped]);
    expect(verdict.replayDisagrees).toBe(true);
    expect(verdict.mark).toBe("similar");
  });

  test("재생 낙찰이 양쪽 다 200건 넘고 재생 차이가 운 폭 밖이면 기대와 반대여도 재생 방향을 따른다", () => {
    const big = month({
      auctionCount: 300,
      modelReplayWins: 70,
      actualReplayWins: 80,
      modelReplayAmount: "10000000.00",
      actualReplayAmount: "30000000.00",
    });
    expect(decideValueCheckVerdict([big, big, big]).mark).toBe("falls-short");
  });

  test("재생 낙찰이 많아도 재생 차이가 운 폭 안이면 반대 방향은 비슷이다", () => {
    const close = month({
      auctionCount: 300,
      modelReplayWins: 70,
      actualReplayWins: 80,
      modelReplayAmount: "20000000.00",
      actualReplayAmount: "20000001.00",
    });
    expect(decideValueCheckVerdict([close, close, close]).mark).toBe("similar");
  });

  test("넣은 공고가 없는 달은 석 달에 세지 않는다", () => {
    const empty = month({ auctionCount: 0 });
    const busy = month({ auctionCount: 40 });
    expect(decideValueCheckVerdict([busy, busy, empty]).mark).toBe("not-yet");
  });
});

describe("영업 준비 규칙(운영자 칸)", () => {
  const active = (overrides: Partial<ValueCheckMonth> = {}) => month({ auctionCount: 40, ...overrides });

  test("200건·10건 넘긴 달 6달이 안 되면 배수가 낮아도 판단 불가다", () => {
    const low = month({ modelExpectedWins: "2.000000" });
    expect(decideSalesReadiness([low, low, low]).readiness).toBe("undecided");
  });

  test("배수가 1.15 미만이면 통계로 비슷이어도 안 먹힘이다", () => {
    const months = Array.from({ length: 6 }, () => active({ modelExpectedWins: "2.200000" }));
    const verdict = decideSalesReadiness(months);
    expect(verdict.multiplier).toBeCloseTo(1.1, 9);
    expect(verdict.readiness).toBe("not-working");
  });

  test("배수 1.3 이상이고 z 1.96 이상이면 먹힘, 배수는 넘어도 z가 모자라면 판단 불가다", () => {
    const tight = Array.from({ length: 6 }, () => active());
    expect(decideSalesReadiness(tight).readiness).toBe("works");

    const noisy = Array.from({ length: 6 }, () => active({ winsDifferenceLow: "-8.000000", winsDifferenceHigh: "10.000000" }));
    expect(decideSalesReadiness(noisy).readiness).toBe("undecided");
  });
});

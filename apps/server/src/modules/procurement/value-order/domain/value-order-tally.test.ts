import { describe, expect, test } from "bun:test";

import { changePercentOf, expectationOf, mainAreaOf, orderCountsOf, storedWinRatio, winRatioText } from "./value-order-tally";

const line = (sequence: number, expected: string | null, first: string | null) => ({
  sequence, expected: expected === null ? null : storedWinRatio(expected), firstExpected: first === null ? null : storedWinRatio(first),
});

describe("값 배정 집계 계산", () => {
  test("저장한 여덟째 자리 기대를 여섯째 자리로 반올림해 낸다", () => {
    expect([storedWinRatio("0.02310050"), storedWinRatio("1.00000000"), storedWinRatio("0")]).toEqual([2_310_050n, 100_000_000n, 0n]);
    expect(["0.02310050", "0.02310049", "1.00000000"].map((text) => winRatioText(storedWinRatio(text)))).toEqual(["0.023101", "0.023100", "1.000000"]);
    expect(() => storedWinRatio("0.123456789")).toThrow();
  });

  test("증감은 첫 번째 기대와 견준 정수 %이고, 첫 번째가 0이면 견주지 않으며 0에는 부호가 없다", () => {
    const change = (expected: string, first: string) => changePercentOf(storedWinRatio(expected), storedWinRatio(first));
    expect([change("0.01500000", "0.02000000"), change("0.02100000", "0.02000000"), change("0.01999000", "0.02000000"), change("0", "0")]).toEqual([-25, 5, 0, null]);
    expect(Object.is(change("0.01999000", "0.02000000"), 0)).toBe(true);
  });

  test("한쪽 기대라도 비어 있는 줄은 평균에서 빼고 건수로 남긴다", () => {
    expect(expectationOf([line(1, "0.02000000", "0.02000000"), line(2, "0.01000000", "0.02000000"), line(3, "0.01000000", null), line(3, null, null)])).toEqual({
      comparedCount: 2, missingCount: 2, winRatio: "0.015000", firstWinRatio: "0.020000", changePercent: -25,
    });
    expect(expectationOf([line(1, null, null)])).toEqual({ comparedCount: 0, missingCount: 1, winRatio: null, firstWinRatio: null, changePercent: null });
  });

  test("순서 건수는 첫 번째, 두 번째, 세 번째부터로 나뉘고 합이 줄 수다", () => {
    expect(orderCountsOf([1, 1, 2, 3, 7].map((sequence) => line(sequence, null, null)))).toEqual({ first: 2, second: 1, thirdOrLater: 2 });
  });

  test("가장 자주 나온 지역을 고르고 같으면 번호가 작은 지역이며, 지역이 없으면 비운다", () => {
    expect(mainAreaOf([[1n, 2n], [2n], [3n]])).toEqual({ areaId: 2n, otherCount: 2 });
    expect(mainAreaOf([[9n], [4n]])).toEqual({ areaId: 4n, otherCount: 1 });
    expect(mainAreaOf([[], []])).toBeNull();
  });
});

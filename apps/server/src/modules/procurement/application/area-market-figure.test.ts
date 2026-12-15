import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal } from "@eatbid/domain";

import { ratioText } from "../infrastructure/drizzle/drizzle-area-market-reader";
import { AREA_DISTRIBUTION_EDGES, baseAmountBandOf, facetsOf, figureOf, EMPTY_FACET_COUNTS } from "./area-market-figure";
import { quartilesOf } from "./area-market";

const rate = (text: string) => bidRate(canonicalDecimal(text, 3));

describe("심화 분석 지역 숫자 규칙(#926)", () => {
  test("표본이 50건 미만이면 값을 버리고 too-few로 표본 수만 남긴다", () => {
    expect(figureOf({ value: "0.1000", count: 49 })).toEqual({ kind: "too-few", count: 49 });
    expect(figureOf({ value: "0.1000", count: 50 })).toEqual({ kind: "value", value: "0.1000", count: 50 });
    expect(figureOf({ value: null, count: 0 })).toEqual({ kind: "too-few", count: 0 });
  });

  test("조건 칸 숫자는 켜진 칸이면 그 축을 뺀 수, 꺼진 칸이면 그 값으로 바꾼 수다", () => {
    const facets = facetsOf({
      ...EMPTY_FACET_COUNTS,
      periods: { "12m": 30, "6m": 10 },
      floorRates: { options: [{ key: rate("88.000"), label: null, count: 12 }, { key: rate("90.000"), label: null, count: 30 }], withoutAxis: 42 },
      awardMethods: { options: [{ key: 31n, label: "최저가", count: 20 }], withoutAxis: 30 },
      baseAmountBands: { options: [{ key: "10m-30m", label: null, count: 7 }], withoutAxis: 30 },
    }, { awardMethodId: null, floorRate: rate("90.000"), itemId: 77n, baseAmountBand: null });
    expect(facets.floorRates.map((toggle) => [String(toggle.key), toggle.applied, toggle.ifToggled])).toEqual([
      ["88.000", false, 12], ["90.000", true, 42],
    ]);
    expect(facets.awardMethods).toEqual([{ key: 31n, label: "최저가", applied: false, ifToggled: 20 }]);
    // 고른 품목이 그 기간에 한 번도 없으면 칸을 더해 끌 수 있게 한다.
    expect(facets.items).toEqual([{ key: 77n, label: null, applied: true, ifToggled: 0 }]);
    expect(facets.baseAmountBands.map((toggle) => [toggle.key, toggle.ifToggled])).toEqual([
      ["under-5m", 0], ["5m-10m", 0], ["10m-30m", 7], ["30m-50m", 0], ["50m-plus", 0],
    ]);
  });

  test("기초금액 칸은 아래 끝 포함·위 끝 미포함이고 마지막 칸은 위 끝이 없다", () => {
    expect(baseAmountBandOf("10m-30m")).toMatchObject({ min: { amount: "10000000.00" }, max: { amount: "30000000.00" } });
    expect(baseAmountBandOf("50m-plus").max).toBeNull();
  });

  test("분포 경계는 0~1%p 0.05 칸과 2·5%p로 23개이고 오름차순이다", () => {
    expect(AREA_DISTRIBUTION_EDGES).toHaveLength(23);
    expect(AREA_DISTRIBUTION_EDGES.slice(0, 3).map(String)).toEqual(["0.0000", "0.0500", "0.1000"]);
    expect(AREA_DISTRIBUTION_EDGES.slice(-3).map(String)).toEqual(["1.0000", "2.0000", "5.0000"]);
  });

  test("시도 사분위는 공고가 있는 시도 사이 순위로 정하고 같은 수는 같은 칸, 0건은 없음이다", () => {
    expect(quartilesOf([0, 10, 20, 30, 40, 40])).toEqual([null, 1, 1, 2, 3, 3]);
    expect(quartilesOf([5])).toEqual([1]);
  });

  test("하한미달 비율은 정수 셈으로 소수 여섯째 자리에서 반올림한다", () => {
    expect(ratioText(1, 3)).toBe("0.333333");
    expect(ratioText(2, 3)).toBe("0.666667");
    expect(ratioText(0, 7)).toBe("0.000000");
    expect(ratioText(5, 5)).toBe("1.000000");
  });
});

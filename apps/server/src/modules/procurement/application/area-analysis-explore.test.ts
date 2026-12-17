import { describe, expect, test } from "bun:test";

import { lowerMedian, narrowToWinners, sidoPrefixOf, sidoRankOf } from "./area-analysis-explore";

describe("지역 둘러보기 셈", () => {
  test("가운데 값은 아래쪽 가운데라 짝수 개면 작은 쪽이고, 없으면 null이다", () => {
    expect(lowerMedian([])).toBeNull();
    expect(lowerMedian([7])).toBe(7);
    expect(lowerMedian([9, 3, 5])).toBe(5);
    expect(lowerMedian([10, 2, 4, 8])).toBe(4);
  });

  test("시도 순위는 공고가 있는 시군구만 세고 같은 수는 같은 순위다", () => {
    const counts = [
      { codeValueId: 1n, rounds: 30 },
      { codeValueId: 2n, rounds: 12 },
      { codeValueId: 3n, rounds: 12 },
      { codeValueId: 4n, rounds: 5 },
      { codeValueId: 5n, rounds: 0 },
    ];
    expect(sidoRankOf(2n, counts)).toEqual({ areaCount: 4, position: 2 });
    expect(sidoRankOf(3n, counts)).toEqual({ areaCount: 4, position: 2 });
    expect(sidoRankOf(4n, counts)).toEqual({ areaCount: 4, position: 4 });
    // 0건이거나 목록에 없는 지역(시도 전체 코드)은 순위를 매기지 않는다.
    expect(sidoRankOf(5n, counts)).toBeNull();
    expect(sidoRankOf(9n, counts)).toBeNull();
  });

  test("시도 묶음은 코드 앞 두 자리이고 끝 세 자리가 000이면 시도 전체다", () => {
    expect(sidoPrefixOf("15653")).toEqual({ prefix: "15", sidoWide: false });
    expect(sidoPrefixOf("15000")).toEqual({ prefix: "15", sidoWide: true });
    expect(sidoPrefixOf("ABC")).toBeNull();
  });

  test("업체 표는 낙찰 업체만 낙찰 수 순으로 좁히고 내 줄은 낙찰 0건이어도 맨 앞이다", () => {
    const firm = (id: bigint, won: number, submitted: number, mine = false) => ({ supplierPartyId: id, mine, submitted, counts: { won } });
    const firms = [firm(1n, 0, 40), firm(2n, 3, 10), firm(3n, 5, 8), firm(4n, 3, 20), firm(9n, 0, 2, true)];
    expect(narrowToWinners(firms, 20).map((each) => each.supplierPartyId)).toEqual([9n, 3n, 4n, 2n]);
    expect(narrowToWinners(firms, 1).map((each) => each.supplierPartyId)).toEqual([9n, 3n]);
  });
});

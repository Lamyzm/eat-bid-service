import { describe, expect, test } from "bun:test";

import { rosterOf, rosterRow, won } from "../testing/panel-round.fixture";
import { belowFloorCountOf, ownBelowFloor, placeOf, runnerUpOf, verdictOf } from "./opened-roster";

/** 하한 금액은 900,000원이다. 1번이 낙찰, 3번은 두 번 넣었고, 5번은 하한미달, 6번은 금액을 관측하지 못했다. */
const roster = rosterOf([
  rosterRow(3n, "905000.00", "90.500", "다 업체"),
  rosterRow(1n, "900020.00", "90.002", "가 업체"),
  rosterRow(5n, "899999.99", "89.999", "마 업체"),
  rosterRow(3n, "901000.50", "90.100", "다 업체"),
  rosterRow(4n, "910000.00", "91.000", "라 업체"),
  rosterRow(6n, null, "101.975"),
]);
const floorUnknown = rosterOf(roster.rows, { floorRate: null });

describe("개찰한 공고의 명단 셈", () => {
  test("하한미달은 하한 금액보다 1전이라도 낮은 줄만 센다", () => {
    expect(belowFloorCountOf(roster)).toBe(1);
    expect(belowFloorCountOf(rosterOf([rosterRow(1n, "900000.00", "90.000")]))).toBe(0);
  });

  test("등수는 하한 이상에서 나보다 낮게 넣은 업체 수로 세고 여러 번 넣은 업체는 한 곳으로 센다", () => {
    expect([1n, 3n, 4n, 5n, 6n].map((party) => placeOf(roster, party))).toEqual([1, 2, 3, null, null]);
  });

  test("기초금액 대비 %가 소수 넷째 자리까지 같으면 같은 등수이고, 투찰률이 같아도 %가 다르면 등수가 다르다", () => {
    const tied = rosterOf([rosterRow(1n, "900000.10", "90.000"), rosterRow(2n, "900000.40", "90.000"), rosterRow(3n, "900005.00", "90.000")]);
    expect([1n, 2n, 3n].map((party) => placeOf(tied, party))).toEqual([1, 1, 3]);
  });

  test("한 줄이라도 하한 이상이면 하한미달이 아니고, 줄이 없거나 판정하지 못하면 모름이다", () => {
    expect([3n, 5n, 6n, 9n].map((party) => ownBelowFloor(roster, party))).toEqual([false, true, null, null]);
  });

  test("낙찰 업체 다음으로 낮은 업체와 명단에 적힌 그 금액을 낸다", () => {
    expect(runnerUpOf(roster, 1n)).toMatchObject({ name: "다 업체", value: { rate: "90.1001", amount: { amount: "901000.50" } } });
    expect(runnerUpOf(rosterOf([rosterRow(1n, "900020.00", "90.002")]), 1n)).toBeNull();
  });

  test("eatbid 값은 내 투찰을 빼고 다른 업체의 가장 낮은 값과 같거나 낮으면 낙찰이다", () => {
    expect(verdictOf(roster, won("900020.00"), 4n)).toBe("won");
    expect(verdictOf(roster, won("900021.00"), 4n)).toBe("lost");
    // 내가 1번이면 내 줄은 견주는 상대가 아니다.
    expect(verdictOf(roster, won("900021.00"), 1n)).toBe("won");
    expect(verdictOf(roster, won("899999.00"), 4n)).toBe("below-floor");
  });

  test("같은 계정의 다른 업체는 실제 투찰을 빼고 받은 값으로 견준다", () => {
    const received = (amount: string) => new Map([[1n, won(amount)]]);
    // 1번이 실제로는 가장 낮게 넣었지만 받은 값은 더 높다.
    expect(verdictOf(roster, won("900500.00"), 4n)).toBe("lost");
    expect(verdictOf(roster, won("900500.00"), 4n, received("900800.00"))).toBe("won");
    expect(verdictOf(roster, won("900800.00"), 4n, received("900500.00"))).toBe("lost");
    expect(verdictOf(roster, won("900800.00"), 4n, received("899000.00"))).toBe("won");
    // 받은 값이 서로 같으면 둘 다 낙찰이라고 하지 않는다. 다른 업체에 지면 그대로 졌다.
    expect(verdictOf(roster, won("900500.00"), 4n, received("900500.00"))).toBeNull();
    expect(verdictOf(roster, won("902000.00"), 4n, received("902000.00"))).toBe("lost");
  });

  test("하한을 모르거나 견줄 다른 업체가 없으면 판정하지 않는다", () => {
    expect([belowFloorCountOf(floorUnknown), placeOf(floorUnknown, 1n), verdictOf(floorUnknown, won("900020.00"), 4n)]).toEqual([null, null, null]);
    expect(verdictOf(rosterOf([rosterRow(1n, "900020.00", "90.002")]), won("900010.00"), 1n)).toBeNull();
  });
});

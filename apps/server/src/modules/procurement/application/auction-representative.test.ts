import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, canonicalDecimal, krw } from "@eatbid/domain";

import type { LedgerOwnBid, LedgerValue } from "./auction-ledger-row";
import { auctionResultOf, belowFloorOf, isNearMiss, nearMissGapOf, representativeOf, representativeOwnOf } from "./auction-representative";
import { percentagePointDifference } from "../domain/percentage-point-difference";

const value = (rate: string): LedgerValue => ({
  rate: baseRelativeBidRate(canonicalDecimal(rate, 4)),
  amount: krw(canonicalDecimal("1000.00", 2)),
});
const ranked = (rate: string, won: boolean, belowFloor: boolean | null) => ({ value: value(rate), won, belowFloor });
const own = (rate: string, won: boolean, belowFloor: boolean): LedgerOwnBid => ({ value: value(rate), won, belowFloor });

describe("공고 하나를 대표하는 규칙(#1244)", () => {
  test("공고 결과는 낙찰 > 하한 위 > 하한미달, 셋이 없으면 유찰 > 명단 대기 > 결과 모름 순서로 가장 좋은 사업장의 결과다", () => {
    expect(auctionResultOf([{ result: "below-floor" }, { result: "won" }, { result: "above-floor" }])).toBe("won");
    expect(auctionResultOf([{ result: "below-floor" }, { result: "above-floor" }])).toBe("above-floor");
    expect(auctionResultOf([{ result: "unknown" }, { result: "roster-pending" }])).toBe("roster-pending");
    expect(auctionResultOf([{ result: "unknown" }, { result: "failed" }])).toBe("failed");
  });

  test("하한 위 값이 따로 있으면 낙찰값에 더 가까운 하한미달 값이 있어도 하한 위 값이 대표다", () => {
    // 낙찰값 88.9000이라 하한미달 88.8990이 더 가깝지만, 대표로 뽑히면 그 공고가 `하한미달`로 보인다.
    const picked = representativeOf([ranked("88.8990", false, true), ranked("89.4000", false, false), ranked("89.1000", false, false)]);
    expect(picked?.value.rate).toBe(baseRelativeBidRate("89.1000"));
    expect(picked?.belowFloor).toBe(false);
  });

  test("낙찰인 값이 있으면 그중 가장 낮은 값이고, 하한미달 값만 있으면 그중 가장 높은 값이다", () => {
    expect(representativeOf([ranked("89.5000", true, false), ranked("89.2000", true, false), ranked("89.0000", false, false)])?.value.rate)
      .toBe(baseRelativeBidRate("89.2000"));
    expect(representativeOf([ranked("87.1000", false, true), ranked("87.9000", false, true)])?.value.rate).toBe(baseRelativeBidRate("87.9000"));
  });

  test("하한을 몰라 견줄 수 없는 값만 있으면 그중 가장 낮은 값이고 값이 없으면 대표가 없다", () => {
    expect(representativeOf([ranked("89.5000", false, null), ranked("89.2000", false, null)])?.value.rate).toBe(baseRelativeBidRate("89.2000"));
    expect(representativeOf([])).toBeNull();
    // 견줄 수 있는 값이 하나라도 있으면 그 값이 앞선다.
    expect(representativeOf([ranked("80.0000", false, null), ranked("87.9000", false, true)])?.value.rate).toBe(baseRelativeBidRate("87.9000"));
  });

  test("사업장 투찰의 대표 값은 투찰 값이 없는 줄을 빼고 같은 규칙으로 고른다", () => {
    expect(representativeOwnOf([null, { value: null, won: false, belowFloor: null }, own("89.3000", false, false), own("88.9500", false, true)])?.rate)
      .toBe(baseRelativeBidRate("89.3000"));
    expect(representativeOwnOf([null])).toBeNull();
  });

  test("값이 하한 아래인지는 장부 하한과 견주고 하한을 모르면 null이다", () => {
    expect(belowFloorOf(value("88.0990"), value("88.1000"))).toBe(true);
    expect(belowFloorOf(value("88.1000"), value("88.1000"))).toBe(false);
    expect(belowFloorOf(value("88.1000"), null)).toBeNull();
  });

  test("아깝게 놓친 차이는 하한 위 내 값 가운데 가장 낮은 값 − 낙찰값이고 내 사업장이 낙찰한 공고는 차이가 없다", () => {
    const winning = value("89.2000");
    expect(nearMissGapOf([
      { result: "above-floor", own: own("89.3500", false, false), winning },
      { result: "above-floor", own: own("89.2420", false, false), winning },
      { result: "below-floor", own: own("89.2100", false, true), winning },
    ])).toBe(percentagePointDifference("0.0420"));
    expect(nearMissGapOf([{ result: "won", own: own("89.2000", true, false), winning }, { result: "above-floor", own: own("89.2100", false, false), winning }])).toBeNull();
    // 하한 위 내 값이 없거나 낙찰값을 모르면 차이가 없다.
    expect(nearMissGapOf([{ result: "below-floor", own: own("89.1000", false, true), winning }])).toBeNull();
    expect(nearMissGapOf([{ result: "above-floor", own: own("89.3000", false, false), winning: null }])).toBeNull();
  });

  test("0 이상 0.1%p 이하만 아깝게 놓친 공고이고 0보다 작은 차이는 세지 않는다", () => {
    expect(isNearMiss(percentagePointDifference("0.0000"))).toBe(true);
    expect(isNearMiss(percentagePointDifference("0.1000"))).toBe(true);
    expect(isNearMiss(percentagePointDifference("0.1001"))).toBe(false);
    expect(isNearMiss(percentagePointDifference("-0.0010"))).toBe(false);
    expect(isNearMiss(null)).toBe(false);
  });
});

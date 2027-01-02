import { describe, expect, test } from "bun:test";
import { canonicalDecimal, ratio } from "@eatbid/domain";

import { kstDate } from "../../../../procurement/domain/kst-day";
import type { FirmPeriodTotals } from "../../../../procurement/shared/firm-period/domain/firm-period-totals";
import { averageAwardCountText, firmItems, firmPlacer, seatKey, type FirmListRule, type PlacementContext } from "./firm-standing";

const sum = (value: string) => {
  const [whole, fraction = ""] = value.split(".");
  return canonicalDecimal(`${whole}.${fraction.padEnd(12, "0")}`, 12);
};
// 예시 값이다. 실제 기준은 운영자가 화면에서 적는다.
const rule: FirmListRule = {
  minimumBidCount: 100,
  minimumAverageAwardCount: canonicalDecimal("2.0", 1),
  awardShareBelow: ratio(canonicalDecimal("0.500000", 6)),
  activeWithinDays: 30,
  highBidFloorMultiplier: canonicalDecimal("1.2000", 4),
  singleSeatShare: ratio(canonicalDecimal("0.800000", 6)),
  excludedAreaCodeValueIds: [71n],
  recommendableShareBelow: null,
};
const firm: FirmPeriodTotals = {
  supplierPartyId: 42n,
  supplierLabel: "예시푸드",
  bidCount: 100,
  awardedCount: 1,
  averageAwardCount: sum("4"),
  nextRankCount: 0,
  belowFloorCount: 0,
  awardedAmount: null,
  lastOpenedOn: kstDate("2026-12-30"),
  highBids: { bidCount: 0, awardedCount: 0, averageAwardCount: sum("0") },
  recommendableBids: { bidCount: 20, unknownFloorBidCount: 0 },
  mainArea: { codeValueId: 72n, bidCount: 90 },
  singleItemBidCount: 50,
  severalItemBidCount: 0,
  topItems: [{ item: "육류", bidCount: 48 }, { item: "가금류", bidCount: 2 }],
};
const context: PlacementContext = {
  rule,
  periodThroughKst: kstDate("2026-12-31"),
  customerSupplierPartyIds: new Set(),
  declinedSupplierPartyIds: new Set(),
  occupiedSeats: new Set(),
};
const place = (changed: Partial<FirmPeriodTotals> = {}, other: Partial<PlacementContext> = {}) =>
  firmPlacer({ ...context, ...other })({ ...firm, ...changed });
const standing = (changed: Partial<FirmPeriodTotals>) => place(changed).standing;

describe("업체 목록의 묶음", () => {
  test("투찰이 기준 수에 닿으면 많이 넣는 업체이고, 낙찰이 평균의 기준 몫에 못 미치면 적은 업체다", () => {
    expect(standing({})).toEqual({ bidsMany: true, awardedFew: true, awardedPercentOfAverage: 25 });
    expect(standing({ bidCount: 99 })?.bidsMany).toBe(false);
    // 기준 몫에 꼭 맞으면 적은 업체가 아니다.
    expect(standing({ awardedCount: 2 })).toMatchObject({ awardedFew: false, awardedPercentOfAverage: 50 });
    expect(standing({ awardedCount: 2, averageAwardCount: sum("4.000000000001") })?.awardedFew).toBe(true);
    // 평균이 작으면 견주지 않는다.
    expect(standing({ awardedCount: 0, averageAwardCount: sum("1.999999999999") })?.awardedFew).toBe(false);
    expect(standing({ awardedCount: 0, averageAwardCount: sum("2") })?.awardedFew).toBe(true);
  });

  test("기간 끝날에서 기준 날수보다 오래 넣지 않은 업체는 두 묶음에 들지 않고 목록에서 뺀다", () => {
    expect(place({ lastOpenedOn: kstDate("2026-12-01") })).toMatchObject({ standing: { bidsMany: true, awardedFew: true }, setAside: [] });
    // 묶음에서는 빠져도 평균과 견준 퍼센트는 그대로다. 이름으로 찾은 업체의 막대가 성적이 나쁠 때만 사라지지 않는다.
    expect(place({ lastOpenedOn: kstDate("2026-11-30") })).toMatchObject({
      standing: { bidsMany: false, awardedFew: false, awardedPercentOfAverage: 25 },
      setAside: ["inactive"],
    });
  });

  test("묶음은 너무 높게 넣은 투찰을 빼고 나누고, 빼면 적은 편이 아닌 업체는 평균과 견준 퍼센트를 내지 않는다", () => {
    // 평균 4건 가운데 3건이 높은 투찰의 몫이다. 빼면 평균이 1건이라 견주지 않는다.
    expect(standing({ highBids: { bidCount: 60, awardedCount: 0, averageAwardCount: sum("3") } }))
      .toEqual({ bidsMany: true, awardedFew: false, awardedPercentOfAverage: null });
    // 높은 투찰로 받은 낙찰을 빼면 적은 업체다. 적는 퍼센트는 빼지 않은 수로 낸다.
    expect(standing({ awardedCount: 3, highBids: { bidCount: 10, awardedCount: 2, averageAwardCount: sum("0.5") } }))
      .toEqual({ bidsMany: true, awardedFew: true, awardedPercentOfAverage: 75 });
    // 아직 세지 않았으면 적은지 가르지 않는다.
    expect(standing({ highBids: null })).toEqual({ bidsMany: true, awardedFew: null, awardedPercentOfAverage: null });
  });
});

describe("처음에 목록에서 빼 두는 업체", () => {
  test("우리 고객, 전화하지 않을 업체, 빼기로 한 지역에 가장 많이 넣은 업체를 까닭과 함께 낸다", () => {
    expect(place({ mainArea: { codeValueId: 71n, bidCount: 90 } }, {
      customerSupplierPartyIds: new Set([42n]),
      declinedSupplierPartyIds: new Set([42n]),
    }).setAside).toEqual(["customer", "declined", "excluded-area"]);
    // 가장 많이 넣은 지역이 다르거나 그 지역을 모르면 지역 때문에 빼지 않는다.
    expect(place({ mainArea: { codeValueId: 72n, bidCount: 51 } }).setAside).toEqual([]);
    expect(place({ mainArea: null }).setAside).toEqual([]);
  });

  test("추천을 받을 수 있는 공고의 몫이 기준보다 적을 때만 빼고, 기준이 없거나 아직 세지 않았으면 빼지 않는다", () => {
    const limited = { rule: { ...rule, recommendableShareBelow: ratio(canonicalDecimal("0.300000", 6)) } };
    const reasons = (recommendableBids: FirmPeriodTotals["recommendableBids"]) => place({ recommendableBids }, limited).setAside;
    expect(reasons({ bidCount: 29, unknownFloorBidCount: 0 })).toEqual(["few-recommendable"]);
    // 기준 몫에 꼭 맞으면 적은 업체가 아니다. 하한율을 모르는 공고는 분모에서 빠진다.
    expect(reasons({ bidCount: 30, unknownFloorBidCount: 0 })).toEqual([]);
    expect(reasons({ bidCount: 29, unknownFloorBidCount: 4 })).toEqual([]);
    expect(reasons({ bidCount: 0, unknownFloorBidCount: 100 })).toEqual([]);
    expect(reasons(null)).toEqual([]);
    expect(place({ recommendableBids: { bidCount: 0, unknownFloorBidCount: 0 } }).setAside).toEqual([]);
  });

  test("넣은 공고 대부분이 계정이 든 한 자리일 때만 고객이 있는 자리에만 넣는 업체다", () => {
    const occupied = { occupiedSeats: new Set([seatKey(72n, "육류")]) };
    expect(place({}, occupied).setAside).toEqual(["occupied-seat"]);
    expect(place({}, { occupiedSeats: new Set([seatKey(72n, "가금류"), seatKey(71n, "육류")]) }).setAside).toEqual([]);
    // 지역 몫이 모자라거나, 두 품목을 팔거나, 품목을 모르면 자리 하나에 매인 업체가 아니다.
    expect(place({ mainArea: { codeValueId: 72n, bidCount: 79 } }, occupied).setAside).toEqual([]);
    expect(place({ topItems: [{ item: "육류", bidCount: 30 }, { item: "가금류", bidCount: 20 }] }, occupied).setAside).toEqual([]);
    expect(place({ singleItemBidCount: 19, topItems: [{ item: "육류", bidCount: 19 }] }, occupied).setAside).toEqual([]);
    expect(place({ mainArea: null }, occupied).setAside).toEqual([]);
    // 여러 품목을 함께 사는 공고도 분모다. 그래서 그런 공고에 주로 넣는 업체는 한 품목 공고가 모두 같은 품목이어도 매인 업체가 아니다.
    expect(place({ singleItemBidCount: 30, severalItemBidCount: 900, topItems: [{ item: "육류", bidCount: 30 }] }, occupied).setAside).toEqual([]);
    expect(place({ severalItemBidCount: 11 }, occupied).setAside).toEqual([]);
  });

  test("기준을 적지 않았으면 묶음을 나누지 않고 우리 고객과 전화하지 않을 업체만 가른다", () => {
    expect(place({ lastOpenedOn: kstDate("2026-01-02"), mainArea: { codeValueId: 71n, bidCount: 90 } }, { rule: null, customerSupplierPartyIds: new Set([42n]) }))
      .toEqual({ standing: null, setAside: ["customer"] });
  });
});

describe("업체 목록에 적는 글", () => {
  test("평균은 원래 합에서 소수 첫째 자리로 한 번만 반올림한다", () => {
    expect(averageAwardCountText(sum("12.349999999999")) as string).toBe("12.3");
    expect(averageAwardCountText(sum("12.35")) as string).toBe("12.4");
    expect(averageAwardCountText(sum("0.04")) as string).toBe("0.0");
    expect(averageAwardCountText(sum("9.95")) as string).toBe("10.0");
  });

  test("품목은 하나인 공고가 충분할 때 둘까지 적고, 아니면 여러 품목인지 모르는 것인지를 가른다", () => {
    const items = (changed: Partial<FirmPeriodTotals>) => firmItems({ ...firm, ...changed });
    expect(items({})).toEqual({ kind: "known", items: ["육류"] });
    expect(items({ topItems: [{ item: "육류", bidCount: 20 }, { item: "가금류", bidCount: 6 }] })).toEqual({ kind: "known", items: ["육류", "가금류"] });
    expect(items({ singleItemBidCount: 19, severalItemBidCount: 20 })).toEqual({ kind: "several" });
    expect(items({ singleItemBidCount: 19, severalItemBidCount: 19 })).toEqual({ kind: "unknown" });
  });
});

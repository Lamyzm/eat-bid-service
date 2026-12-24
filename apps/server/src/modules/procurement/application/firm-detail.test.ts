import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, fixedClock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { kstMonth } from "../domain/kst-month";
import { fillFirmMonths, GetFirmDetail, mostEnteredAxes } from "./firm-detail";
import type { FirmDetailReader, FirmSearchUsageStore } from "./firm-detail-reader";
import { FirmQueryInvalid, FirmSearchQuotaExceeded } from "./firm-failures";
import { kstDayOf, SearchFirms } from "./search-firms";

const NOW = Temporal.Instant.from("2026-12-15T15:30:00Z");
const method = { codeValueId: 31n, code: "01", scheme: "eat:award-method", label: "최저가" };
const rate = (value: string) => bidRate(canonicalDecimal(value, 3));

function unusedReader(overrides: Partial<FirmDetailReader> = {}): FirmDetailReader {
  const unused = () => { throw new Error("이 시험에서 읽으면 안 된다"); };
  return {
    readHead: unused,
    readRoundBasis: async () => null,
    readMainAreaLineage: unused,
    readHeadFacts: unused,
    readMainAreas: unused,
    readBundles: unused,
    readAwardMethod: unused,
    readProfileFacts: unused,
    readBids: unused,
    search: unused,
    ...overrides,
  };
}

describe("업체 상세 use case 규칙(#936)", () => {
  test("기본 묶음은 두 축이 모두 관측된 묶음 가운데 가장 많이 넣은 것이고, 없으면 거르지 않는다", () => {
    const bundles = [
      { awardMethod: null, floorRate: null, auctionCount: 9 },
      { awardMethod: method, floorRate: rate("88.000"), auctionCount: 5 },
      { awardMethod: method, floorRate: rate("90.000"), auctionCount: 2 },
    ];
    expect(mostEnteredAxes(bundles)).toEqual({ awardMethod: method, floorRate: rate("88.000") });
    expect(mostEnteredAxes([bundles[0]!])).toEqual({ awardMethod: null, floorRate: null });
  });

  test("달 막대는 창의 모든 달을 오래된 달부터 싣고 넣은 공고가 없는 달은 0이다", () => {
    const months = fillFirmMonths(
      { fromMonth: kstMonth("2026-10"), throughMonth: kstMonth("2026-12") },
      [{ month: kstMonth("2026-11"), auctionCount: 3, wonCount: 1 }],
    );
    expect(months.map((row) => [String(row.month), row.auctionCount, row.wonCount])).toEqual([
      ["2026-10", 0, 0],
      ["2026-11", 3, 1],
      ["2026-12", 0, 0],
    ]);
  });

  test("검색 한도의 날짜 경계는 KST 0시다", () => {
    // 15:30Z는 KST 다음 날 00:30이다.
    expect(kstDayOf(NOW)).toBe("2026-12-16");
    expect(kstDayOf(Temporal.Instant.from("2026-12-15T14:59:59Z"))).toBe("2026-12-15");
  });

  test("이용권이 없으면 업체를 읽지 않고 검색 횟수도 쓰지 않는다", async () => {
    const usage: FirmSearchUsageStore = {
      consume: () => { throw new Error("횟수를 쓰면 안 된다"); },
      read: () => { throw new Error("횟수를 읽으면 안 된다"); },
    };
    const closed = { holdsPass: async () => false };
    const search = new SearchFirms(unusedReader(), usage, closed, fixedClock(NOW), 100);
    const result = await Effect.runPromise(search.execute({ workspaceId: 1n, principalId: 2n, text: "축산", afterSupplierPartyId: null, limit: 100, includeMainArea: false }));
    expect(result).toEqual({ kind: "no-pass" });
  });

  test("하루 횟수를 다 쓰면 검색을 읽지 않고 한도 실패다", async () => {
    const usage: FirmSearchUsageStore = { consume: async () => null, read: async () => 100 };
    const search = new SearchFirms(unusedReader(), usage, { holdsPass: async () => true }, fixedClock(NOW), 100);
    const exit = await Effect.runPromise(Effect.flip(search.execute({ workspaceId: 1n, principalId: 2n, text: "축산", afterSupplierPartyId: null, limit: 100, includeMainArea: false })));
    expect(exit).toBeInstanceOf(FirmSearchQuotaExceeded);
  });

  test("커서에 build를 함께 보내지 않으면 읽기 전에 잘못된 입력이다", async () => {
    const detail = new GetFirmDetail(unusedReader(), { holdsPass: async () => true }, fixedClock(NOW));
    const exit = await Effect.runPromise(Effect.flip(detail.bids({
      workspaceId: 1n,
      supplierPartyId: 7n,
      scope: { period: "12m", awardMethodId: null, floorRate: null },
      awardedOnly: false,
      organizationId: null,
      cursor: { auctionAttemptId: 9n, buildId: null },
      limit: 20,
    })));
    expect(exit).toBeInstanceOf(FirmQueryInvalid);
  });

  test("머리 찾기 업체 묶음은 하루 검색 횟수를 쓰지 않고 앞 다섯 줄과 전체 수를 낸다(#1005)", async () => {
    const usage: FirmSearchUsageStore = {
      consume: () => { throw new Error("횟수를 쓰면 안 된다"); },
      read: () => { throw new Error("횟수를 읽으면 안 된다"); },
    };
    const row = (id: bigint) => ({
      supplierPartyId: id,
      name: `축산${id}`,
      sameName: false,
      lastBidAt: NOW,
      recentAuctionCount: 1,
      recentWonCount: 0,
      topOrganization: null,
    });
    let asked = 0;
    const reader = unusedReader({
      search: async (input) => {
        asked = input.limit;
        return { kind: "page", rows: [1n, 2n, 3n, 4n, 5n].map(row), sameNameCount: 0, totalCount: 42 };
      },
    });
    const search = new SearchFirms(reader, usage, { holdsPass: async () => true }, fixedClock(NOW), 100);
    const result = await Effect.runPromise(search.preview({ workspaceId: 1n, text: "축산", limit: 5 }));
    expect(asked).toBe(5);
    expect(result.kind === "ready" ? [result.value.rows.length, result.value.totalCount] : null).toEqual([5, 42]);
  });

  test("이용권이 없으면 머리 찾기 업체 묶음도 읽지 않는다", async () => {
    const usage: FirmSearchUsageStore = { consume: async () => 1, read: async () => 1 };
    const search = new SearchFirms(unusedReader(), usage, { holdsPass: async () => false }, fixedClock(NOW), 100);
    expect(await Effect.runPromise(search.preview({ workspaceId: 1n, text: "축산", limit: 5 }))).toEqual({ kind: "no-pass" });
  });
});

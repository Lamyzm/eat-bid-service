import { describe, expect, test } from "bun:test";

describe("AuctionId 도메인 불변식", () => {
  test("불투명한 양수 bigint이며 Number 없이 직렬화한다", async () => {
    const domain = await import("./auction-id").catch(() => undefined);
    expect(domain, "AuctionId domain value must exist").toBeDefined();
    const value = domain!.auctionId(9_007_199_254_740_993n);
    expect(value).toBe<bigint>(9_007_199_254_740_993n);
    expect(domain!.auctionIdToString(value)).toBe("9007199254740993");
    expect(domain!.auctionId(9_223_372_036_854_775_807n)).toBe<bigint>(9_223_372_036_854_775_807n);
    expect(() => domain!.auctionId(0n)).toThrow("positive");
    expect(() => domain!.auctionId(-1n)).toThrow("positive");
    expect(() => domain!.auctionId(9_223_372_036_854_775_808n)).toThrow("signed bigint");
  });
});

import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, Temporal, type Clock } from "@eatbid/domain";

import type { AreaAuctionCountQuery, DirectoryReader } from "../../application/directory-reader";
import { CachedDirectoryReader } from "./cached-directory-reader";

function movingClock(start: string): Clock & { advance(hours: number): void } {
  let now = Temporal.Instant.from(start);
  return { now: () => now, advance: (hours) => { now = now.add({ hours }); } };
}

function counting(): DirectoryReader & { names: number; counts: number; fail: boolean } {
  const source = {
    names: 0,
    counts: 0,
    fail: false,
    organizationNames: async () => {
      source.names += 1;
      if (source.fail) throw new Error("db down");
      return [{ organizationId: 1n, label: "김해중앙초등학교" }];
    },
    openAuctions: async () => [],
    activeRoundSummaryBuildId: async () => 212n,
    areaAuctionCounts: async () => {
      source.counts += 1;
      return new Map([[460n, 1392]]);
    },
    auctionsByBidNumber: async () => [],
  };
  return source;
}

const countQuery = (roundSummaryBuildId: bigint): AreaAuctionCountQuery => ({
  roundSummaryBuildId,
  openedFrom: Temporal.Instant.from("2025-11-30T15:00:00Z"),
  openedBefore: Temporal.Instant.from("2026-11-30T15:00:00Z"),
  floorRate: bidRate(canonicalDecimal("90.000", 3)),
});

describe("머리 검색 재사용 장식자", () => {
  test("기관 이름은 동시에 물어도 한 번만 읽고 여섯 시간 뒤 다시 읽는다", async () => {
    const clock = movingClock("2026-12-11T03:00:00Z");
    const source = counting();
    const cached = new CachedDirectoryReader(source, clock);
    await Promise.all([cached.organizationNames(), cached.organizationNames()]);
    expect(source.names).toBe(1);
    clock.advance(5);
    await cached.organizationNames();
    expect(source.names).toBe(1);
    clock.advance(2);
    await cached.organizationNames();
    expect(source.names).toBe(2);
  });

  test("읽기 실패는 굳히지 않아 다음 검색이 다시 읽는다", async () => {
    const source = counting();
    source.fail = true;
    const cached = new CachedDirectoryReader(source, movingClock("2026-12-11T03:00:00Z"));
    await expect(cached.organizationNames()).rejects.toThrow("db down");
    source.fail = false;
    await expect(cached.organizationNames()).resolves.toHaveLength(1);
    expect(source.names).toBe(2);
  });

  test("지역 수는 요약 발행이 키라 발행이 바뀌면 바로 다시 센다", async () => {
    const source = counting();
    const cached = new CachedDirectoryReader(source, movingClock("2026-12-11T03:00:00Z"));
    await cached.areaAuctionCounts(countQuery(212n));
    await cached.areaAuctionCounts(countQuery(212n));
    expect(source.counts).toBe(1);
    await cached.areaAuctionCounts(countQuery(213n));
    expect(source.counts).toBe(2);
  });
});

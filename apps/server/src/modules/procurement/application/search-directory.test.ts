import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";

import { EffectRunner } from "../../../platform/effect/effect-runner";
import { kstMonth } from "../domain/kst-month";
import type { CodeReferenceRecord } from "./auction-reader";
import type { BidNumberLookup, DirectoryOpenAuctionRecord, DirectoryReader, OrganizationNameRecord } from "./directory-reader";
import type { EligibilityAreaCatalog, EligibilityAreaReader } from "./eligibility-area-reader";
import { bidNumberLookupOf, directoryNeedle, SearchDirectory } from "./search-directory";

const asOf = Temporal.Instant.from("2026-12-11T03:00:00Z");

const area = (codeValueId: bigint, code: string, label: string | null): CodeReferenceRecord => ({
  codeValueId,
  code,
  scheme: "eat:eligibility-area",
  label,
});

const catalog: EligibilityAreaCatalog = {
  scheme: "eat:eligibility-area",
  groups: [{
    all: area(48n, "15000", "경남/전체"),
    parts: [area(460n, "15653", "경남/김해시"), area(461n, "15330", "경남/양산시"), area(462n, "15999", null)],
  }],
  areaCount: 4,
  unlabeledAreaCount: 1,
};

const names: OrganizationNameRecord[] = [
  { organizationId: 3n, label: "김해중앙초등학교병설유치원" },
  { organizationId: 1n, label: "김해중앙초등학교" },
  { organizationId: 2n, label: "부산김해중학교" },
  { organizationId: 4n, label: "양산초등학교" },
];

const open = (auctionAttemptId: bigint, organizationId: bigint, closesAt: string | null): DirectoryOpenAuctionRecord => ({
  auctionAttemptId,
  organizationId,
  title: `공고 ${auctionAttemptId}`,
  displayBidNo: null,
  closesAt: closesAt === null ? null : Temporal.Instant.from(closesAt),
  floorRate: null,
});

function reader(overrides: Partial<DirectoryReader> = {}): DirectoryReader & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    organizationNames: async () => {
      calls.push("names");
      return names;
    },
    openAuctions: async () => [
      open(11n, 2n, "2026-12-14T01:00:00Z"),
      open(12n, 2n, null),
      open(13n, 2n, "2026-12-12T01:00:00Z"),
    ],
    activeRoundSummaryBuildId: async () => 212n,
    areaAuctionCounts: async (query) => {
      calls.push(`counts:${query.roundSummaryBuildId}:${query.openedFrom.toString()}:${query.openedBefore.toString()}`);
      return new Map([[460n, 1392], [48n, 20]]);
    },
    auctionsByBidNumber: async (lookup: BidNumberLookup) => {
      calls.push(`bid:${lookup.kind}`);
      return [];
    },
    ...overrides,
  };
}

const areas: EligibilityAreaReader = {
  listAreas: async () => catalog,
  previewCoverage: async () => {
    throw new Error("검색은 미리보기를 부르지 않는다");
  },
};

const run = (directory: DirectoryReader, q: string, kind: "organization" | "area" | "auction" | null = null) =>
  new EffectRunner().run(new SearchDirectory(directory, areas, fixedClock(asOf)).execute({ q, kind }));

describe("머리 검색 use case", () => {
  test("공고번호는 끝자리까지면 그 번호, 앞부분이면 앞부분 찾기다", () => {
    expect(bidNumberLookupOf("E261211-706791-0")).toEqual({ kind: "exact", displayBidNo: "E261211-706791-0" });
    expect(bidNumberLookupOf("e261211-706791")).toEqual({ kind: "prefix", displayBidNoPrefix: "E261211-706791" });
    expect(bidNumberLookupOf("E261211-706791-")).toEqual({ kind: "prefix", displayBidNoPrefix: "E261211-706791" });
    expect(bidNumberLookupOf("261211-706791")).toBeNull();
    expect(bidNumberLookupOf("김해")).toBeNull();
  });

  test("이름 비교는 공백과 빗금을 걷어 `경남 김해`가 `경남/김해시`에 닿는다", () => {
    expect(directoryNeedle("경남/김해시").includes(directoryNeedle("경남 김해"))).toBe(true);
  });

  test("기관은 이름이 더 맞는 순이고 줄마다 마감 이른 공고부터 붙인다", async () => {
    const result = await run(reader(), "  김해중앙초등학교 ");
    expect(result.q).toBe("김해중앙초등학교");
    expect(result.organizations?.totalCount).toBe(2);
    expect(result.organizations?.rows.map((row) => row.organizationId)).toEqual([1n, 3n]);

    const broad = await run(reader(), "김해");
    // `김해`로 시작하는 둘이 가운데 든 부산김해중학교보다 먼저다.
    expect(broad.organizations?.rows.map((row) => row.organizationId)).toEqual([1n, 3n, 2n]);
    expect(broad.organizations?.rows[2]?.openAuctionCount).toBe(3);
    expect(broad.organizations?.rows[2]?.openAuctions.map((auction) => auction.auctionAttemptId)).toEqual([13n, 11n, 12n]);

    const middle = await run(reader(), "중학교");
    expect(middle.organizations?.rows.map((row) => row.organizationId)).toEqual([2n]);
  });

  test("지역은 라벨이 있는 코드만 찾고 닫힌 12달 수가 많은 순이며 그 창과 발행을 싣는다", async () => {
    const directory = reader();
    const result = await run(directory, "경남");
    expect(result.areas?.rows.map((row) => [row.area.codeValueId, row.auctionCount])).toEqual([[460n, 1392], [48n, 20], [461n, 0]]);
    expect(result.areas?.window).toEqual({ fromMonth: kstMonth("2025-12"), throughMonth: kstMonth("2026-11") });
    expect(result.areas?.roundSummaryBuildId).toBe(212n);
    // 창은 KST 달 경계다. 이번 달(12월)은 넣지 않는다.
    expect(directory.calls).toContain("counts:212:2025-11-30T15:00:00Z:2026-11-30T15:00:00Z");
  });

  test("팔레트는 묶음마다 세 줄이고 종류를 고르면 그 묶음만 싣는다", async () => {
    const palette = await run(reader(), "초등");
    expect(palette.organizations?.rows.length).toBe(3);
    expect(palette.auctions).toEqual({ totalCount: 0, rows: [] });

    const onlyAreas = await run(reader(), "경남", "area");
    expect(onlyAreas.organizations).toBeNull();
    expect(onlyAreas.auctions).toBeNull();
    expect(onlyAreas.areas?.rows.length).toBe(3);
  });

  test("공고번호를 붙여 넣으면 이름 목록을 읽지 않고 번호로만 찾는다", async () => {
    const directory = reader();
    const result = await run(directory, "E261211-706791-0");
    expect(directory.calls).toEqual(["bid:exact"]);
    expect(result.organizations).toEqual({ totalCount: 0, rows: [] });
  });

  test("요약 발행이 없으면 지역 수를 세지 않고 발행 없음을 말한다", async () => {
    const directory = reader({ activeRoundSummaryBuildId: async () => null });
    const result = await run(directory, "김해", "area");
    expect(result.areas?.roundSummaryBuildId).toBeNull();
    expect(result.areas?.rows).toEqual([{ area: area(460n, "15653", "경남/김해시"), auctionCount: 0 }]);
  });

  test("저장소가 실패하면 의존성 실패로 바꾼다", async () => {
    const directory = reader({ organizationNames: async () => Promise.reject(new Error("db down")) });
    await expect(run(directory, "김해")).rejects.toMatchObject({ name: "ProcurementDependencyUnavailable" });
  });
});

describe("머리 검색 순위의 동률", () => {
  test("이름 순위가 같으면 마감 전 공고가 많은 기관이 먼저다", async () => {
    const directory = reader({
      organizationNames: async () => [
        { organizationId: 7n, label: "가야초등학교" },
        { organizationId: 2n, label: "나래초등학교" },
      ],
    });
    const result = await run(directory, "초등학교");
    expect(result.organizations?.rows.map((row) => row.organizationId)).toEqual([2n, 7n]);
  });
});

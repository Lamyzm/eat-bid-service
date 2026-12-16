import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { BuildScopedOrganizationDirectory } from "../infrastructure/caching/build-scoped-organization-directory";
import type { CodeReferenceRecord } from "./auction-reader";
import type { EligibilityAreaReader } from "./eligibility-area-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import { bidNumberLookup, matchAreas, matchOrganizations, SearchHead } from "./head-search";
import type { HeadSearchReader, OrganizationDirectory, OrganizationDirectoryEntry } from "./head-search-reader";

const area = (id: bigint, label: string): CodeReferenceRecord => ({ codeValueId: id, code: id.toString(), scheme: "eat:eligibility-area", label });
const at = (text: string) => Temporal.Instant.from(text);
const school = (id: bigint, name: string, lastAnnouncedAt = "2026-12-01T00:00:00Z"): OrganizationDirectoryEntry => ({
  organizationId: id, name, area: null, lastAnnouncedAt: at(lastAnnouncedAt),
});

describe("머리 찾기 고르기(#938)", () => {
  test("지역은 시도/시군구 조각과 견주어 띄어쓰기·빗금을 무시하고 목록 순서(시도 전체 먼저)를 지킨다", () => {
    const areas = [area(1n, "경남/전체"), area(2n, "경남/김해시"), area(3n, "경남/양산시"), area(4n, "부산/전체")];
    expect(matchAreas(areas, "김해").map((row) => row.codeValueId)).toEqual([2n]);
    expect(matchAreas(areas, "경남").map((row) => row.codeValueId)).toEqual([1n, 2n, 3n]);
    expect(matchAreas(areas, "경남 김해").map((row) => row.codeValueId)).toEqual([2n]);
  });

  test("라벨이 없는 지역 코드는 이름으로 찾지 않는다", () => {
    expect(matchAreas([{ ...area(1n, "x"), label: null }], "김해")).toEqual([]);
  });

  test("학교는 같은 이름·앞 일치·담김 순이고 같은 등급이면 최근 공고 기관이 먼저, 다섯 곳까지다", () => {
    const entries = [
      school(1n, "신김해초등학교", "2026-12-10T00:00:00Z"),
      school(2n, "김해중학교", "2026-10-01T00:00:00Z"),
      school(3n, "김해삼계초등학교", "2026-12-12T00:00:00Z"),
      school(4n, "김해"),
      ...Array.from({ length: 5 }, (_, index) => school(BigInt(10 + index), `김해학교${index.toString()}`)),
    ];
    const picked = matchOrganizations(entries, "김해").map((row) => row.organizationId);
    expect(picked).toEqual([4n, 3n, 10n, 11n, 12n]);
    expect(matchOrganizations(entries, "신김해").map((row) => row.organizationId)).toEqual([1n]);
  });

  test("공고번호 열쇠는 일련 여섯 자리이거나 공고번호를 앞에서부터 일련까지 적었을 때만 낸다", () => {
    expect(bidNumberLookup("706941")).toEqual({ serial: "706941", prefix: null });
    expect(bidNumberLookup(" e261215-706941 ")).toEqual({ serial: "706941", prefix: "E261215-706941" });
    expect(bidNumberLookup("E261215-706941-0")).toEqual({ serial: "706941", prefix: "E261215-706941-0" });
    expect(bidNumberLookup("70694")).toBeNull();
    expect(bidNumberLookup("E261215")).toBeNull();
    expect(bidNumberLookup("김해 706941")).toBeNull();
    expect(bidNumberLookup("%706941%")).toBeNull();
  });
});

function readerOf(overrides: Partial<HeadSearchReader> = {}): HeadSearchReader & { readonly calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    readActiveDirectoryBuildId: async () => 7n,
    readOrganizationDirectory: async (buildId) => {
      calls.push(`directory:${buildId.toString()}`);
      return { buildId, entries: [school(41n, "김해삼계초등학교")] };
    },
    findAuctionsByBidNumber: async (lookup) => {
      calls.push(`auctions:${lookup.serial}`);
      return [];
    },
    ...overrides,
  };
}

const areaReader = (areas: readonly CodeReferenceRecord[]): EligibilityAreaReader => ({
  listAreas: async () => ({ scheme: "eat:eligibility-area", groups: [{ all: areas[0]!, parts: areas.slice(1) }], areaCount: areas.length, unlabeledAreaCount: 0 }),
  previewCoverage: async () => { throw new Error("쓰지 않음"); },
});

describe("머리 찾기 use case(#938)", () => {
  const clock = fixedClock(at("2026-12-16T09:00:00Z"));

  test("세 묶음을 함께 찾고 숫자가 없는 검색어는 공고 표를 읽지 않는다", async () => {
    const reader = readerOf();
    const useCase = new SearchHead(areaReader([area(1n, "경남/전체"), area(2n, "경남/김해시")]), new BuildScopedOrganizationDirectory(reader), reader, clock);
    const result = await Effect.runPromise(useCase.execute("김해"));
    expect(result.areas.map((row) => row.codeValueId)).toEqual([2n]);
    expect(result.organizations.map((row) => row.organizationId)).toEqual([41n]);
    expect(result.auctions).toEqual([]);
    expect(reader.calls).toEqual(["directory:7"]);
    expect(result.asOf.toString()).toBe("2026-12-16T09:00:00Z");
  });

  test("한 묶음을 못 읽으면 빈 묶음으로 숨기지 않고 의존성 실패로 닫는다", async () => {
    const reader = readerOf({ findAuctionsByBidNumber: async () => { throw new Error("db"); } });
    const useCase = new SearchHead(areaReader([area(1n, "경남/전체")]), new BuildScopedOrganizationDirectory(reader), reader, clock);
    const exit = await Effect.runPromiseExit(useCase.execute("706941"));
    expect(exit._tag).toBe("Failure");
    expect(JSON.stringify(exit)).toContain(ProcurementDependencyUnavailable.name);
  });

  test("회차 요약 build가 아직 없으면 학교 묶음은 비고 나머지는 찾는다", async () => {
    const reader = readerOf({ readActiveDirectoryBuildId: async () => null });
    const useCase = new SearchHead(areaReader([area(1n, "경남/김해시")]), new BuildScopedOrganizationDirectory(reader), reader, clock);
    const result = await Effect.runPromise(useCase.execute("김해"));
    expect(result.organizations).toEqual([]);
    expect(result.areas).toHaveLength(1);
  });
});

describe("build 단위 기관 목록(#938)", () => {
  test("같은 build면 다시 만들지 않고 동시에 온 첫 요청들은 만들기 하나를 나눠 쓴다", async () => {
    const reader = readerOf();
    const directory = new BuildScopedOrganizationDirectory(reader);
    await Promise.all([directory.read(), directory.read()]);
    await directory.read();
    expect(reader.calls).toEqual(["directory:7"]);
  });

  test("build가 바뀌면 새 목록을 뒤에서 만들며 그동안은 이전 목록으로 답한다", async () => {
    let active = 7n;
    let release: (value: OrganizationDirectory) => void = () => undefined;
    const reader = readerOf({
      readActiveDirectoryBuildId: async () => active,
      readOrganizationDirectory: async (buildId) => buildId === 7n
        ? { buildId, entries: [school(1n, "옛 학교")] }
        : new Promise<OrganizationDirectory>((resolve) => { release = resolve; }),
    });
    const directory = new BuildScopedOrganizationDirectory(reader);
    expect((await directory.read())?.buildId).toBe(7n);
    active = 8n;
    expect((await directory.read())?.buildId).toBe(7n);
    release({ buildId: 8n, entries: [school(2n, "새 학교")] });
    await Promise.resolve();
    await Promise.resolve();
    expect((await directory.read())?.buildId).toBe(8n);
  });
});

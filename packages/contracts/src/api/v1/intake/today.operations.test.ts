import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { intakeTodayQuerySchema, intakeTodayV1Operations } from "./today.operations";
import { intakeTodayPageSize, intakeTodayV1ResponseSchema } from "./today.response";

const operation = intakeTodayV1Operations.listTodayIntake;
const RUN = "0f5f5d3c-6a1b-4f2e-9c8d-1a2b3c4d5e6f";

const meta = {
  asOf: "2026-12-14T01:30:00Z",
  day: "2026-12-14",
  lineage: {
    buildId: "42", sourceReleaseId: RUN, calcVersion: "mart-r1", computedAt: "2026-12-14T01:20:00Z",
    coverage: null, regionScheme: "eat:auction-location-sigungu",
  },
  calculationVersion: "intake-today-1",
  sampleCount: 1,
} as const;

const sido = { codeValueId: "11", code: "48", scheme: "eat:auction-location-sido", label: "경남" } as const;

const noticeRow = {
  auctionAttemptId: "7001",
  runId: RUN,
  runRowCount: 1,
  arrivedAt: "2026-12-14T01:05:10Z",
  organization: { organizationId: "41", label: "김해대곡초등학교" },
  title: "2027년 1월 식재료 구매",
  displayBidNo: "E261210-706738-0",
  region: { sido, sigungu: null },
  baseAmount: { amount: "6924920.00", currency: "KRW" },
  floorRate: { value: "90.000", unit: "percentage-points" },
  closesAt: "2026-12-16T01:00:00Z",
  opensAt: "2026-12-16T02:00:00Z",
} as const;

const base = {
  runs: [{ runId: RUN, kind: "poll", startedAt: "2026-12-14T01:00:00Z", endedAt: "2026-12-14T01:05:00Z", count: 1 }],
  bySido: { sidos: [{ sido, shapeKeys: [], count: 1 }], unknownRegionCount: 0 },
  nextCursor: null,
  meta,
} as const;

describe("listTodayIntake operation 계약", () => {
  test("공개 registry가 이 operation을 한 번만 갖고 server가 구현한다", () => {
    const found = publicHttpOperationRegistry.filter((candidate) => candidate.operationId === "listTodayIntake");
    expect(found.length).toBe(1);
    expect(found[0]?.implementationOwner).toBe("server");
  });

  test("수집 표지와 같은 resource intake 아래 versioned 경로가 파생된다", () => {
    expect(operation.method).toBe("get");
    expect(operation.openApiPath).toBe("/api/v1/intake/today");
    expect(operation.buildPath({ path: undefined, query: { kind: "notices", sido: "11" } })).toBe("/api/v1/intake/today?kind=notices&sido=11");
  });

  test("잘못된 query·사라진 쪽 키는 400, 미로그인은 401, 원장을 못 읽으면 503 Problem이다", () => {
    expect(operation.successStatuses).toEqual([200]);
    expect(operation.problemStatuses).toEqual([400, 401, 500, 503]);
  });

  test("갈래는 필수이고 시도·회차·쪽 키는 숫자 id와 소문자 uuid만 받는다", () => {
    expect(intakeTodayQuerySchema.parse({ kind: "results", sido: "11", runId: RUN, cursor: "7001" }).kind).toBe("results");
    expect(() => intakeTodayQuerySchema.parse({})).toThrow();
    expect(() => intakeTodayQuerySchema.parse({ kind: "all" })).toThrow();
    expect(() => intakeTodayQuerySchema.parse({ kind: "notices", sido: "경남" })).toThrow();
    expect(() => intakeTodayQuerySchema.parse({ kind: "notices", runId: RUN.toUpperCase() })).toThrow();
    expect(() => intakeTodayQuerySchema.parse({ kind: "notices", since: "2026-12-14" })).toThrow();
  });

  test("새 공고 응답은 회차 띠·시도별 건수·줄·계보를 싣고 줄은 한 쪽 상한을 넘지 못한다", () => {
    const parsed = intakeTodayV1ResponseSchema.parse({ ...base, kind: "notices", rows: [noticeRow] });
    expect(parsed.kind).toBe("notices");
    const tooMany = Array.from({ length: intakeTodayPageSize + 1 }, (_, index) => ({ ...noticeRow, auctionAttemptId: `${7001 + index}` }));
    expect(() => intakeTodayV1ResponseSchema.parse({ ...base, kind: "notices", rows: tooMany })).toThrow();
  });

  test("결과 줄은 개찰 시각·낙찰 업체·기초금액 축 낙찰률을 싣고 새 공고 줄 꼴로는 받지 않는다", () => {
    const resultRow = {
      ...noticeRow,
      closesAt: undefined,
      opensAt: undefined,
      openedAt: "2026-12-14T01:00:00Z",
      winner: { supplierPartyId: "9", label: "용인푸드" },
      awardedBidRate: { value: "90.0520", unit: "percentage-points" },
      listCount: 39,
    };
    const { closesAt: _closes, opensAt: _opens, ...row } = resultRow;
    expect(intakeTodayV1ResponseSchema.parse({ ...base, kind: "results", rows: [row] }).kind).toBe("results");
    expect(() => intakeTodayV1ResponseSchema.parse({ ...base, kind: "results", rows: [noticeRow] })).toThrow();
    // 유찰로 단정하지 않는다 — 낙찰 판정 미관측은 null이다.
    expect(intakeTodayV1ResponseSchema.parse({ ...base, kind: "results", rows: [{ ...row, winner: null, awardedBidRate: null }] }).kind)
      .toBe("results");
  });

  test("활성 build 전에는 계보가 비고 줄이 없어도 회차 띠는 남는다", () => {
    const empty = intakeTodayV1ResponseSchema.parse({
      ...base,
      kind: "notices",
      rows: [],
      bySido: { sidos: [], unknownRegionCount: 0 },
      meta: {
        ...meta,
        sampleCount: 0,
        lineage: { buildId: null, sourceReleaseId: null, calcVersion: null, computedAt: null, coverage: null, regionScheme: null },
      },
    });
    expect(empty.runs.length).toBe(1);
    expect(empty.rows).toEqual([]);
  });

  test("회차 종류는 정기 수집과 아침 정리 둘뿐이고 수집 모드 이름을 싣지 않는다", () => {
    const run = base.runs[0];
    expect(() => intakeTodayV1ResponseSchema.parse({ ...base, kind: "notices", rows: [], runs: [{ ...run, kind: "poll-open" }] })).toThrow();
    expect(() => intakeTodayV1ResponseSchema.parse({ ...base, kind: "notices", rows: [], runs: [{ ...run, mode: "poll-open" }] })).toThrow();
  });
});

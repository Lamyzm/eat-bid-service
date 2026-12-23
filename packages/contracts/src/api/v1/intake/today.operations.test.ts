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

  test("참가제한지역 거름은 선택이고 숫자 id 하나 또는 여럿을 같은 키 반복으로 받으며 공고지역 시도 키와 따로 둔다", () => {
    // 없으면 지금과 같은 요청이다 — 옛 web이 보내는 요청이 그대로 통과한다.
    expect(intakeTodayQuerySchema.parse({ kind: "notices" }).eligibilityArea).toBeUndefined();
    // query string은 값 하나와 여럿을 구분하지 못하므로 하나도 배열로 받는다(열린 공고 목록과 같은 정규화).
    expect(intakeTodayQuerySchema.parse({ kind: "notices", eligibilityArea: "15653" }).eligibilityArea).toEqual(["15653"]);
    expect(intakeTodayQuerySchema.parse({ kind: "results", eligibilityArea: ["15653", "15000"], sido: "11" })).toMatchObject({
      eligibilityArea: ["15653", "15000"],
      sido: "11",
    });
    expect(operation.buildPath({ path: undefined, query: { kind: "notices", eligibilityArea: ["15653", "15000"] } }))
      .toBe("/api/v1/intake/today?eligibilityArea=15653&eligibilityArea=15000&kind=notices");
    // 빈 목록은 "거르지 않음"과 "아무것도 통과 못 함"을 가를 수 없어 400이다. 이름·숫자 아닌 값·상한 초과도 400이다.
    expect(() => intakeTodayQuerySchema.parse({ kind: "notices", eligibilityArea: [] })).toThrow();
    expect(() => intakeTodayQuerySchema.parse({ kind: "notices", eligibilityArea: ["경남/김해시"] })).toThrow();
    expect(() => intakeTodayQuerySchema.parse({ kind: "notices", eligibilityArea: ["0"] })).toThrow();
    expect(() => intakeTodayQuerySchema.parse({ kind: "notices", eligibilityArea: Array.from({ length: 201 }, (_, index) => `${index + 1}`) })).toThrow();
    expect(intakeTodayQuerySchema.parse({ kind: "notices", eligibilityArea: Array.from({ length: 200 }, (_, index) => `${index + 1}`) }).eligibilityArea)
      .toHaveLength(200);
  });

  test("거름 기준 meta.eligibility는 선택이고 참가제한지역 체계만 말하며 거름 없는 응답에는 키가 없다", () => {
    const filtered = intakeTodayV1ResponseSchema.parse({
      ...base,
      kind: "notices",
      rows: [noticeRow],
      meta: { ...meta, eligibility: { scheme: "eat:eligibility-area", areaCount: 2, unobservedCount: 3 } },
    });
    expect(filtered.meta.eligibility).toEqual({ scheme: "eat:eligibility-area", areaCount: 2, unobservedCount: 3 });
    // 거름 없는 응답은 키가 없어도 통과한다 — 배포 중 옛 server 응답을 새 web이 받는 경우다.
    expect(intakeTodayV1ResponseSchema.parse({ ...base, kind: "notices", rows: [noticeRow] }).meta.eligibility).toBeUndefined();
    // 공고지역 체계를 거름 기준으로 적으면 두 체계가 한 이름으로 섞인 것이다(AGENTS 6).
    expect(() => intakeTodayV1ResponseSchema.parse({
      ...base,
      kind: "notices",
      rows: [noticeRow],
      meta: { ...meta, eligibility: { scheme: "eat:auction-location-sido", areaCount: 2, unobservedCount: 0 } },
    })).toThrow();
    expect(() => intakeTodayV1ResponseSchema.parse({
      ...base,
      kind: "notices",
      rows: [noticeRow],
      meta: { ...meta, eligibility: { scheme: "eat:eligibility-area", areaCount: 2, unobservedCount: 0, matchedCount: 1 } },
    })).toThrow();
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

  test("덧붙임 칸은 배열로 펴고 옛 web의 include=item 한 값도 받으며 갈래에 없는 칸과 최근 목록 없는 거름은 400이다(#1243)", () => {
    expect(intakeTodayQuerySchema.parse({ kind: "notices", include: "item" })).toEqual({ kind: "notices", include: ["item"] });
    expect(intakeTodayQuerySchema.parse({ kind: "notices", include: ["recent", "item-counts"], items: "육류", itemUnknown: "include", q: "대곡" }))
      .toEqual({ kind: "notices", include: ["recent", "item-counts"], items: ["육류"], itemUnknown: "include", q: "대곡" });
    expect(intakeTodayQuerySchema.safeParse({ kind: "notices", include: "winners" }).success).toBe(false);
    expect(intakeTodayQuerySchema.safeParse({ kind: "results", include: ["recent", "item-counts"] }).success).toBe(false);
    expect(intakeTodayQuerySchema.safeParse({ kind: "results", include: "recent", q: "대곡" }).success).toBe(false);
    expect(intakeTodayQuerySchema.safeParse({ kind: "notices", items: "육류" }).success).toBe(false);
    expect(intakeTodayQuerySchema.safeParse({ kind: "notices", include: "recent", items: "육류", itemUnknown: "only" }).success).toBe(false);
    expect(intakeTodayQuerySchema.safeParse({ kind: "notices", include: "recent", items: "축산" }).success).toBe(false);
    expect(intakeTodayQuerySchema.parse({ kind: "results", sido: "11", include: ["recent", "winners"] })).toMatchObject({ sido: "11" });
  });

  test("최근 목록·낙찰 업체 순위·품목 수는 물은 응답에만 있고 갈래마다 다른 칸이다(#1243)", () => {
    const base = { runs: [], bySido: { sidos: [], unknownRegionCount: 0 }, nextCursor: null, meta };
    const notices = {
      ...base,
      kind: "notices",
      rows: [noticeRow],
      recent: { total: 41, rows: [noticeRow], lastNoticeDay: "2026-12-11" },
      itemCounts: {
        items: ["육류", "가금류", "농산물", "수산물", "가공식품", "김치류", "곡류", "우유류"].map((item, index) => ({ item, count: index === 0 ? 4 : 0 })),
        unknownItemCount: 1,
      },
    };
    expect(intakeTodayV1ResponseSchema.parse(notices)).toEqual(notices);
    // 원자 여덟 개를 늘 싣는다.
    expect(intakeTodayV1ResponseSchema.safeParse({ ...notices, itemCounts: { items: [{ item: "육류", count: 4 }], unknownItemCount: 1 } }).success).toBe(false);
    expect(intakeTodayV1ResponseSchema.safeParse({ ...notices, winners: { results: 1, awarded: 1, top: [] } }).success).toBe(false);
    const winners = { results: 2, awarded: 1, top: [{ rank: 1, supplierPartyId: "77", name: null, auctionCount: 1 }] };
    expect(intakeTodayV1ResponseSchema.safeParse({ ...base, kind: "results", rows: [], winners }).success).toBe(true);
    expect(intakeTodayV1ResponseSchema.safeParse({ ...base, kind: "results", rows: [], winners: { ...winners, top: [{ ...winners.top[0], rank: 0 }] } }).success)
      .toBe(false);
  });
});

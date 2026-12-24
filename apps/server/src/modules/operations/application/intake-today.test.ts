import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { RoundSummarySource } from "../../../platform/database/round-summary/round-summary-basis";
import { kstDate } from "../../procurement/domain/kst-day";
import { ReadIntakeOpenings } from "./intake-openings";
import { IntakeTodayCursorMissing, IntakeTodayUnavailable, ReadIntakeToday } from "./intake-today";
import type {
  IntakeOpeningsRecord,
  IntakeTodayBuild,
  IntakeTodayPage,
  IntakeTodayPageQuery,
  IntakeTodayReader,
  IntakeTodayRowRecord,
  IntakeTodayScope,
} from "./intake-today-reader";

const lineage = {
  buildId: 42n, sourceReleaseId: "release", calcVersion: "mart-r1", computedAt: Temporal.Instant.from("2026-12-14T00:00:00Z"),
  coverage: null, regionScheme: null,
} as const;

function row(id: bigint): IntakeTodayRowRecord {
  return {
    kind: "notices", auctionAttemptId: id, runId: null, runRowCount: 1, arrivedAt: Temporal.Instant.from("2026-12-14T00:05:10Z"),
    organization: null, title: null, displayBidNo: null, sido: null, sigungu: null, baseAmount: null, floorRate: null, itemLabel: null,
    closesAt: null, opensAt: null,
  };
}

const build: IntakeTodayBuild = { lineage, rounds: null };
const rounds: RoundSummarySource = { buildId: 42n, publicationsAfterBuild: 0, resultsThrough: null, translateRegionTo: null, collected: null };

class FakeReader implements IntakeTodayReader {
  scopes: IntakeTodayScope[] = [];
  queries: IntakeTodayPageQuery[] = [];
  calls: string[] = [];
  openingsInput: Parameters<IntakeTodayReader["openings"]>[0] | null = null;
  constructor(
    private readonly active: IntakeTodayBuild | null,
    private readonly page_: IntakeTodayPage,
    private readonly broken = false,
    private readonly opening: IntakeOpeningsRecord = { dayStart: null, total: 0, sidos: [], unknownRegionCount: 0 },
  ) {}
  async activeBuild() {
    if (this.broken) throw new Error("연결 끊김");
    return this.active;
  }
  async overview(scope: IntakeTodayScope) {
    this.scopes.push(scope);
    return { runs: [], sidos: [], unknownRegionCount: 0, sampleCount: 0, eligibility: null };
  }
  async page(_scope: IntakeTodayScope, query: IntakeTodayPageQuery) {
    this.queries.push(query);
    return this.page_;
  }
  async winners() {
    this.calls.push("winners");
    return { results: 3, awarded: 2, top: [{ rank: 1, supplierPartyId: 9001n, label: "가나푸드", auctionCount: 2 }] };
  }
  async itemCounts() {
    this.calls.push("item-counts");
    return { items: [{ item: "육류" as const, count: 4 }], unknownItemCount: 1 };
  }
  async lastArrivalBefore() {
    this.calls.push("last-arrival");
    // 2026-12-11(금) 18:30 KST다.
    return Temporal.Instant.from("2026-12-11T09:30:00Z");
  }
  async openings(input: Parameters<IntakeTodayReader["openings"]>[0]) {
    this.openingsInput = input;
    return this.opening;
  }
}

const page = (rows: IntakeTodayRowRecord[], hasMore = false, total = rows.length): IntakeTodayPage => ({ kind: "rows", rows, hasMore, total });

const input = { kind: "notices", sidoId: null, eligibilityAreaIds: null, runId: null, cursor: null } as const;

describe("오늘 수집 use case", () => {
  test("오늘은 서버 시계의 KST 달력일이고 그 날 00시부터 다음 날 00시까지 반열림 구간이다", async () => {
    // 2026-12-14 08:30 KST는 UTC로 앞날이다. UTC 날짜로 자르면 오늘 아침 줄이 어제로 간다.
    const reader = new FakeReader(build, page([]));
    const today = await Effect.runPromise(
      new ReadIntakeToday(reader, fixedClock(Temporal.Instant.from("2026-12-13T23:30:00Z")), { pageSize: 20, perRun: 3 }).execute(input),
    );
    expect(String(today.day)).toBe("2026-12-14");
    expect(reader.scopes[0]?.window.from.toString()).toBe("2026-12-13T15:00:00Z");
    expect(reader.scopes[0]?.window.until.toString()).toBe("2026-12-14T15:00:00Z");
    expect(reader.queries[0]).toMatchObject({ perRun: 3, limit: 20 });
  });

  test("참가제한지역 목록은 줄뿐 아니라 회차 띠·시도별 건수를 읽는 scope에도 같이 실린다", async () => {
    const clock = fixedClock(Temporal.Instant.from("2026-12-14T01:30:00Z"));
    const reader = new FakeReader(build, page([]));
    await Effect.runPromise(new ReadIntakeToday(reader, clock, { pageSize: 20, perRun: 3 }).execute({ ...input, eligibilityAreaIds: [15653n, 15000n] }));
    expect(reader.scopes[0]?.eligibilityAreaIds).toEqual([15653n, 15000n]);
    // 시도(공고지역)는 scope가 아니라 줄 쪽 query에만 걸린다 — 두 체계가 한 필드에 섞이지 않는다.
    expect(reader.queries[0]).not.toHaveProperty("eligibilityAreaIds");
    await Effect.runPromise(new ReadIntakeToday(reader, clock, { pageSize: 20, perRun: 3 }).execute(input));
    expect(reader.scopes[1]?.eligibilityAreaIds).toBeNull();
  });

  test("더 있으면 이 쪽 마지막 줄의 공고 id가 다음 쪽 키이고, 없으면 null이다", async () => {
    const clock = fixedClock(Temporal.Instant.from("2026-12-14T01:30:00Z"));
    const more = new ReadIntakeToday(new FakeReader(build, page([row(9n), row(8n)], true)), clock, { pageSize: 2, perRun: 3 });
    expect((await Effect.runPromise(more.execute(input))).nextCursor).toBe(8n);
    const last = new ReadIntakeToday(new FakeReader(build, page([row(9n)])), clock, { pageSize: 2, perRun: 3 });
    expect((await Effect.runPromise(last.execute(input))).nextCursor).toBeNull();
  });

  test("활성 build가 없으면 줄을 읽지 않고 빈 줄을 내며, 그때 쪽 키는 사라진 줄이다", async () => {
    const clock = fixedClock(Temporal.Instant.from("2026-12-14T01:30:00Z"));
    const reader = new FakeReader(null, page([row(1n)]));
    const today = await Effect.runPromise(new ReadIntakeToday(reader, clock, { pageSize: 20, perRun: 3 }).execute(input));
    expect(today.rows).toEqual([]);
    expect(reader.queries).toEqual([]);
    const failure = await Effect.runPromise(Effect.flip(new ReadIntakeToday(reader, clock, { pageSize: 20, perRun: 3 }).execute({ ...input, cursor: 5n })));
    expect(failure).toBeInstanceOf(IntakeTodayCursorMissing);
  });

  test("최근 목록을 물으면 회차로 자르지 않은 60줄 쪽을 거름과 함께 한 번 더 읽고 앞날 마지막 새 공고 날을 KST로 싣는다", async () => {
    const clock = fixedClock(Temporal.Instant.from("2026-12-14T01:30:00Z"));
    const reader = new FakeReader(build, page([row(9n)], false, 41));
    const filter = { items: ["육류" as const], itemUnknown: "include" as const, searchText: "가나" };
    const today = await Effect.runPromise(new ReadIntakeToday(reader, clock, { pageSize: 20, perRun: 3 }).execute({
      ...input, sidoId: 15n, include: { recent: true, winners: true, itemCounts: true }, filter,
    }));

    expect(reader.queries).toEqual([
      { sidoId: 15n, runId: null, cursor: null, perRun: 3, limit: 20 },
      { sidoId: 15n, runId: null, cursor: null, perRun: null, limit: 60, filter },
    ]);
    expect(today.recent).toEqual({ total: 41, rows: [row(9n)], lastNoticeDay: kstDate("2026-12-11") });
    // 순위는 결과 갈래만 있다 — 새 공고 갈래에서는 묻지 않는다. 품목 수는 새 공고 갈래만이다.
    expect(reader.calls).toEqual(["last-arrival", "item-counts"]);
    expect(today.winners).toBeUndefined();
    expect(today.itemCounts?.unknownItemCount).toBe(1);
  });

  test("결과 갈래는 최근 목록에 품목 거름을 걸지 않고 낙찰 업체 순위를 싣는다", async () => {
    const clock = fixedClock(Temporal.Instant.from("2026-12-14T01:30:00Z"));
    const reader = new FakeReader(build, page([]));
    const today = await Effect.runPromise(new ReadIntakeToday(reader, clock, { pageSize: 20, perRun: 3 }).execute({
      ...input, kind: "results", include: { recent: true, winners: true, itemCounts: true },
    }));

    expect(reader.queries[1]).toEqual({ sidoId: null, runId: null, cursor: null, perRun: null, limit: 60, filter: undefined });
    expect(reader.calls).toEqual(["winners"]);
    expect(today.winners?.top[0]).toMatchObject({ rank: 1, auctionCount: 2 });
    expect(today.recent?.lastNoticeDay).toBeNull();
  });

  test("활성 build가 없으면 물은 칸을 0건으로 싣는다", async () => {
    const clock = fixedClock(Temporal.Instant.from("2026-12-14T01:30:00Z"));
    const today = await Effect.runPromise(new ReadIntakeToday(new FakeReader(null, page([])), clock, { pageSize: 20, perRun: 3 }).execute({
      ...input, include: { recent: true, winners: false, itemCounts: true },
    }));

    expect(today.recent).toEqual({ total: 0, rows: [], lastNoticeDay: null });
    expect(today.itemCounts?.items).toHaveLength(8);
    expect(today.itemCounts?.items.every((entry) => entry.count === 0)).toBe(true);
  });

  test("원장을 못 읽으면 원인을 감싼 의존성 실패 하나로 낸다", async () => {
    const clock = fixedClock(Temporal.Instant.from("2026-12-14T01:30:00Z"));
    const reader = new FakeReader(build, page([]), true);
    const failure = await Effect.runPromise(Effect.flip(new ReadIntakeToday(reader, clock, { pageSize: 20, perRun: 3 }).execute(input)));
    expect(failure).toBeInstanceOf(IntakeTodayUnavailable);
  });
});

describe("전국 개찰 예정 수 use case", () => {
  // 2026-12-12(토) 10:00 KST다.
  const saturday = fixedClock(Temporal.Instant.from("2026-12-12T01:00:00Z"));
  const sido = { sido: { codeValueId: 15n, code: "26", scheme: "eat:auction-location-sido", label: "부산" }, shapeKeys: ["26"], count: 30 };

  test("회차 요약 활성 build에서 오늘 0시부터 15일 창을 묻고 첫 개찰일이 오늘이 아니면 그 날을 오늘이 아님으로 낸다", async () => {
    const reader = new FakeReader({ lineage, rounds }, page([]), false, {
      dayStart: Temporal.Instant.from("2026-12-13T15:00:00Z"), total: 31, sidos: [sido], unknownRegionCount: 1,
    });
    const openings = await Effect.runPromise(new ReadIntakeOpenings(reader, saturday).execute());

    expect(reader.openingsInput).toMatchObject({
      rounds, from: Temporal.Instant.from("2026-12-11T15:00:00Z"), until: Temporal.Instant.from("2026-12-26T15:00:00Z"),
    });
    // 토요일에 열면 다음 개찰일은 월요일(12-14)이다.
    expect(openings.opening).toEqual({ day: kstDate("2026-12-14"), today: false, total: 31, sidos: [sido], unknownRegionCount: 1 });
  });

  test("오늘 개찰이 있으면 오늘이고, 창 안에 없거나 활성 build가 없으면 없음이다", async () => {
    const todayReader = new FakeReader(build, page([]), false, { dayStart: Temporal.Instant.from("2026-12-11T15:00:00Z"), total: 5, sidos: [], unknownRegionCount: 5 });
    expect((await Effect.runPromise(new ReadIntakeOpenings(todayReader, saturday).execute())).opening).toMatchObject({ day: "2026-12-12", today: true });

    expect((await Effect.runPromise(new ReadIntakeOpenings(new FakeReader(build, page([])), saturday).execute())).opening).toBeNull();
    const noBuild = new FakeReader(null, page([]));
    expect(await Effect.runPromise(new ReadIntakeOpenings(noBuild, saturday).execute())).toMatchObject({ lineage: null, opening: null });
    expect(noBuild.openingsInput).toBeNull();
  });
});

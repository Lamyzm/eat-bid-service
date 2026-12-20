import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { IntakeTodayCursorMissing, IntakeTodayUnavailable, ReadIntakeToday } from "./intake-today";
import type {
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

class FakeReader implements IntakeTodayReader {
  scopes: IntakeTodayScope[] = [];
  queries: IntakeTodayPageQuery[] = [];
  constructor(private readonly build: typeof lineage | null, private readonly page_: IntakeTodayPage, private readonly broken = false) {}
  async activeBuild() {
    if (this.broken) throw new Error("연결 끊김");
    return this.build;
  }
  async overview(scope: IntakeTodayScope) {
    this.scopes.push(scope);
    return { runs: [], sidos: [], unknownRegionCount: 0, sampleCount: 0, eligibility: null };
  }
  async page(_scope: IntakeTodayScope, query: IntakeTodayPageQuery) {
    this.queries.push(query);
    return this.page_;
  }
}

const input = { kind: "notices", sidoId: null, eligibilityAreaIds: null, runId: null, cursor: null } as const;

describe("오늘 수집 use case", () => {
  test("오늘은 서버 시계의 KST 달력일이고 그 날 00시부터 다음 날 00시까지 반열림 구간이다", async () => {
    // 2026-12-14 08:30 KST는 UTC로 앞날이다. UTC 날짜로 자르면 오늘 아침 줄이 어제로 간다.
    const reader = new FakeReader(lineage, { kind: "rows", rows: [], hasMore: false });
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
    const reader = new FakeReader(lineage, { kind: "rows", rows: [], hasMore: false });
    await Effect.runPromise(new ReadIntakeToday(reader, clock, { pageSize: 20, perRun: 3 }).execute({ ...input, eligibilityAreaIds: [15653n, 15000n] }));
    expect(reader.scopes[0]?.eligibilityAreaIds).toEqual([15653n, 15000n]);
    // 시도(공고지역)는 scope가 아니라 줄 쪽 query에만 걸린다 — 두 체계가 한 필드에 섞이지 않는다.
    expect(reader.queries[0]).not.toHaveProperty("eligibilityAreaIds");
    await Effect.runPromise(new ReadIntakeToday(reader, clock, { pageSize: 20, perRun: 3 }).execute(input));
    expect(reader.scopes[1]?.eligibilityAreaIds).toBeNull();
  });

  test("더 있으면 이 쪽 마지막 줄의 공고 id가 다음 쪽 키이고, 없으면 null이다", async () => {
    const clock = fixedClock(Temporal.Instant.from("2026-12-14T01:30:00Z"));
    const more = new ReadIntakeToday(new FakeReader(lineage, { kind: "rows", rows: [row(9n), row(8n)], hasMore: true }), clock, { pageSize: 2, perRun: 3 });
    expect((await Effect.runPromise(more.execute(input))).nextCursor).toBe(8n);
    const last = new ReadIntakeToday(new FakeReader(lineage, { kind: "rows", rows: [row(9n)], hasMore: false }), clock, { pageSize: 2, perRun: 3 });
    expect((await Effect.runPromise(last.execute(input))).nextCursor).toBeNull();
  });

  test("활성 build가 없으면 줄을 읽지 않고 빈 줄을 내며, 그때 쪽 키는 사라진 줄이다", async () => {
    const clock = fixedClock(Temporal.Instant.from("2026-12-14T01:30:00Z"));
    const reader = new FakeReader(null, { kind: "rows", rows: [row(1n)], hasMore: false });
    const today = await Effect.runPromise(new ReadIntakeToday(reader, clock, { pageSize: 20, perRun: 3 }).execute(input));
    expect(today.rows).toEqual([]);
    expect(reader.queries).toEqual([]);
    const failure = await Effect.runPromise(Effect.flip(new ReadIntakeToday(reader, clock, { pageSize: 20, perRun: 3 }).execute({ ...input, cursor: 5n })));
    expect(failure).toBeInstanceOf(IntakeTodayCursorMissing);
  });

  test("원장을 못 읽으면 원인을 감싼 의존성 실패 하나로 낸다", async () => {
    const clock = fixedClock(Temporal.Instant.from("2026-12-14T01:30:00Z"));
    const reader = new FakeReader(lineage, { kind: "rows", rows: [], hasMore: false }, true);
    const failure = await Effect.runPromise(Effect.flip(new ReadIntakeToday(reader, clock, { pageSize: 20, perRun: 3 }).execute(input)));
    expect(failure).toBeInstanceOf(IntakeTodayUnavailable);
  });
});

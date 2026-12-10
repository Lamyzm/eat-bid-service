import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";

import { disposableDatabase, type TestSql } from "../../fixtures/disposable-database.fixture";
import {
  DrizzleCollectionMonitorReader,
  type CollectionMonitorDatabase,
} from "../modules/operations/infrastructure/drizzle/drizzle-collection-monitor-reader";

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({
  task: "574-collection-monitor",
  migrationApplyCount: 1,
  seed: async () => undefined,
});

// 2026-12-09(수) 12:00 KST. poll-open(평일 9~16시)·poll-results(평일 9~12시) 판정 창 안이다.
const wednesdayNoon = Temporal.Instant.from("2026-12-09T03:00:00Z");
// 2026-12-12(토) 12:00 KST. 평일만 보는 모드는 창 밖이다.
const saturdayNoon = Temporal.Instant.from("2026-12-12T03:00:00Z");

let runSequence = 0;

/** 합성 run 한 줄. 상태별 DB check(`run_terminal_metadata`·`run_published_count_matches_expected`)를 만족하게 채운다. */
async function run(
  owner: TestSql,
  input: {
    readonly mode: string;
    readonly workflow: string | null;
    readonly startedAt: string;
    readonly status: "published" | "validated" | "failed";
    readonly expected?: number;
    readonly failure?: string;
  },
): Promise<void> {
  runSequence += 1;
  const id = `00000000-0000-4000-8000-${runSequence.toString().padStart(12, "0")}`;
  const expected = input.expected ?? 1;
  const ended = input.status === "validated" ? null : Temporal.Instant.from(input.startedAt).add({ minutes: 1 }).toString();
  await owner`
    insert into ingest.run
      (run_id, mode, status, build_sha, parser_version, workflow_name, started_at, ended_at, failure_category,
       expected_count, captured_count, published_count, excluded_count)
    values (${id}::uuid, ${input.mode}, ${input.status}, ${"a".repeat(40)}, 'eat-parser-1', ${input.workflow},
      ${input.startedAt}::timestamptz, ${ended}::timestamptz, ${input.status === "failed" ? input.failure ?? "SOURCE_CONTRACT" : null},
      ${expected}, ${expected}, ${input.status === "published" ? expected : 0}, 0)`;
}

async function violation(
  owner: TestSql,
  input: { readonly key: string; readonly expectation: string; readonly firstSeenAt: string; readonly resolvedAt?: string },
): Promise<void> {
  await owner`
    insert into monitoring.violation
      (environment, violation_key, expectation_key, severity, title, detail, runbook, first_seen_at, last_seen_at, observation, resolved_at)
    values ('prod', ${input.key}, ${input.expectation}, 'critical', '제목', '내용', 'docs/operations/collection-runbook.md',
      ${input.firstSeenAt}::timestamptz, ${input.firstSeenAt}::timestamptz, 'observed', ${input.resolvedAt ?? null}::timestamptz)`;
}

describe("수집 관제 reader(PostgreSQL)", () => {
  test("예약 실행 하나의 run 둘을 회차 하나로 묶고 평가기와 같은 정의로 생산적 시각·빈 발행 수·중앙값을 읽는다", async () => {
    await withDatabase(async ({ owner, api }) => {
      const mode = "poll-open";
      // 직전 발행 회차 셋(건수 1·10·2)과 30일 창 밖의 옛 발행 회차 하나.
      await run(owner, { mode, workflow: "w-old", startedAt: "2026-10-01T03:00:00Z", status: "published", expected: 99 });
      await run(owner, { mode, workflow: "w-1", startedAt: "2026-12-09T01:00:00Z", status: "published", expected: 1 });
      await run(owner, { mode, workflow: "w-2", startedAt: "2026-12-09T01:10:00Z", status: "published", expected: 10 });
      await run(owner, { mode, workflow: "w-3", startedAt: "2026-12-09T01:20:00Z", status: "published", expected: 2 });
      // 실패 회차.
      await run(owner, { mode, workflow: "w-4", startedAt: "2026-12-09T01:30:00Z", status: "failed", failure: "SOURCE_CONTRACT" });
      // 한 예약 실행이 남긴 두 행: 발행된 run과 끝나지 않은 채 남은 run(#391).
      await run(owner, { mode, workflow: "w-5", startedAt: "2026-12-09T02:00:00Z", status: "published", expected: 3 });
      await run(owner, { mode, workflow: "w-5", startedAt: "2026-12-09T02:00:00Z", status: "validated", expected: 1 });
      // 0건 발행 회차: 발행됐지만 생산적이지 않다.
      await run(owner, { mode, workflow: "w-6", startedAt: "2026-12-09T02:10:00Z", status: "published", expected: 0 });
      // 아직 끝 기록이 없는 마지막 회차.
      await run(owner, { mode, workflow: "w-7", startedAt: "2026-12-09T02:50:00Z", status: "validated", expected: 12 });

      await violation(owner, { key: "productive-freshness:poll-open", expectation: "productive-freshness", firstSeenAt: "2026-12-09T02:30:00Z" });
      await violation(owner, { key: "capture-freshness", expectation: "capture-freshness", firstSeenAt: "2026-12-09T02:40:00Z" });
      await violation(owner, {
        key: "zero-yield-run:poll-open",
        expectation: "zero-yield-run",
        firstSeenAt: "2026-12-01T00:00:00Z",
        resolvedAt: "2026-12-02T00:00:00Z",
      });
      await violation(owner, {
        key: "zero-yield-run:poll-open",
        expectation: "zero-yield-run",
        firstSeenAt: "2026-09-01T00:00:00Z",
        resolvedAt: "2026-09-02T00:00:00Z",
      });

      const reader = new DrizzleCollectionMonitorReader(drizzle({ client: api }) as unknown as CollectionMonitorDatabase);
      const board = await reader.readBoard(wednesdayNoon);
      const pollOpen = board.sources.find((source) => source.mode === mode);
      expect(board.sources.map((source) => source.mode)).toEqual(
        expect.arrayContaining(["poll-open", "poll-results", "daily-reconcile", "backfill", "replay"]),
      );
      expect(pollOpen?.inJudgeWindow).toBe(true);
      expect(pollOpen?.lastTick).toMatchObject({ outcome: "unfinished", workflowName: "w-7" });
      expect(pollOpen?.lastPublishedTick).toMatchObject({ workflowName: "w-6", publishedCount: 0, productive: false });
      // 평가기 정의: 발행됐고 기대 건수가 0보다 큰 run의 가장 늦은 시작(기간 제한 없음).
      expect(pollOpen?.lastProductiveAt?.toString()).toBe("2026-12-09T02:00:00Z");
      expect(pollOpen?.emptyPublishedRunsSinceProductive).toBe(1);
      // w-6 앞의 발행 회차 w-5(3)·w-3(2)·w-2(10)·w-1(1). 30일 창 밖의 w-old는 들지 않는다.
      expect(pollOpen?.previousPublishedSampleSize).toBe(4);
      expect(String(pollOpen?.previousPublishedMedian)).toBe("2.5");
      expect(pollOpen?.lastFailedTick).toMatchObject({ workflowName: "w-4", failureCategory: "SOURCE_CONTRACT" });
      expect(pollOpen?.failedTicks7d).toBe(1);
      expect(pollOpen?.openViolationCount).toBe(1);
      expect(board.openViolations.map((open) => open.violationKey)).toEqual(["productive-freshness:poll-open", "capture-freshness"]);

      const saturday = await reader.readBoard(saturdayNoon);
      expect(saturday.sources.find((source) => source.mode === mode)?.inJudgeWindow).toBe(false);
      expect(saturday.sources.find((source) => source.mode === "daily-reconcile")?.inJudgeWindow).toBe(true);

      const id = pollOpen?.collectionSourceId ?? 0n;
      const detail = await reader.readSource(id, wednesdayNoon);
      // w-5는 행이 둘이어도 회차 하나다. 시작이 늦은 회차부터.
      expect(detail?.ticks.map((tick) => [tick.workflowName, tick.outcome])).toEqual([
        ["w-7", "unfinished"],
        ["w-6", "published"],
        ["w-5", "published"],
        ["w-4", "failed"],
        ["w-3", "published"],
        ["w-2", "published"],
        ["w-1", "published"],
      ]);
      expect(detail?.ticks[2]).toMatchObject({ publishedCount: 3, productive: true });
      // 열린 위반과 30일 안에 닫힌 위반만. 모드 없는 위반은 원장 목록에만 있다.
      expect(detail?.violations.map((item) => [item.violationKey, item.resolvedAt === null])).toEqual([
        ["productive-freshness:poll-open", true],
        ["zero-yield-run:poll-open", false],
      ]);
      expect(await reader.readSource(32_768n, wednesdayNoon)).toBeNull();
    });
  });

  test("임시 PostgreSQL 컨테이너를 남기지 않는다", async () => {
    await expectOwnedContainersCleanedUp();
  });
});

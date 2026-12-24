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
    readonly status: "published" | "validated" | "running" | "failed";
    readonly expected?: number;
    readonly failure?: string;
  },
): Promise<void> {
  runSequence += 1;
  const id = `00000000-0000-4000-8000-${runSequence.toString().padStart(12, "0")}`;
  const expected = input.expected ?? 1;
  const ended = input.status === "validated" || input.status === "running" ? null : Temporal.Instant.from(input.startedAt).add({ minutes: 1 }).toString();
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
  input: {
    readonly key: string;
    readonly firstSeenAt: string;
    readonly severity?: "critical" | "normal";
    readonly resolvedAt?: string;
  },
): Promise<void> {
  await owner`
    insert into monitoring.violation
      (environment, violation_key, expectation_key, severity, title, detail, runbook, first_seen_at, last_seen_at, observation, resolved_at)
    values ('prod', ${input.key}, ${input.key.split(":")[0] ?? input.key}, ${input.severity ?? "critical"}, '제목', '내용',
      'docs/operations/collection-runbook.md', ${input.firstSeenAt}::timestamptz, ${input.firstSeenAt}::timestamptz, 'observed',
      ${input.resolvedAt ?? null}::timestamptz)`;
}

/**
 * 수집 관제 읽기 GRANT는 넓힌 readiness가 배포된 다음 릴리스에 나간다(ADR 0092 결정 6 정정). 이 시험은 그 GRANT와 같은 최소 권한을
 * 직접 주고 api 역할로 읽어, 그 권한만으로 reader가 돈다는 것을 확인한다.
 */
async function grantCollectionMonitorRead(owner: TestSql): Promise<void> {
  await owner`grant usage on schema ingest, monitoring to eatbid_api`;
  await owner`grant select on ingest.collection_source, ingest.run, monitoring.violation, monitoring.round to eatbid_api`;
}

function readerOf(api: TestSql): DrizzleCollectionMonitorReader {
  return new DrizzleCollectionMonitorReader(drizzle({ client: api }) as unknown as CollectionMonitorDatabase);
}

describe("수집 관제 reader(PostgreSQL)", () => {
  test("예약 실행 하나의 run 둘을 회차 하나로 묶고 상세를 낸 회차를 기준으로 생산적 시각·빈 발행 수·중앙값을 읽는다", async () => {
    await withDatabase(async ({ owner, api }) => {
      await grantCollectionMonitorRead(owner);
      const mode = "poll-open";
      // 발행 회차 다섯(옛 것 99건 포함)과 실패 하나. 발행 회차가 15개 못 되니 이력 창은 전체로 넓어진다.
      await run(owner, { mode, workflow: "w-old", startedAt: "2026-10-01T03:00:00Z", status: "published", expected: 99 });
      // 이름 없이 끝 기록 없이 남은 옛 run(운영에서 본 꼴).
      await run(owner, { mode, workflow: null, startedAt: "2026-10-14T01:00:00Z", status: "validated", expected: 1 });
      await run(owner, { mode, workflow: "w-1", startedAt: "2026-12-09T01:00:00Z", status: "published", expected: 1 });
      await run(owner, { mode, workflow: "w-2", startedAt: "2026-12-09T01:10:00Z", status: "published", expected: 10 });
      await run(owner, { mode, workflow: "w-3", startedAt: "2026-12-09T01:20:00Z", status: "published", expected: 2 });
      await run(owner, { mode, workflow: "w-4", startedAt: "2026-12-09T01:30:00Z", status: "failed", failure: "SOURCE_CONTRACT" });
      // 한 예약 실행이 남긴 두 행: 발행된 run과 끝나지 않은 채 남은 run(#391).
      await run(owner, { mode, workflow: "w-5", startedAt: "2026-12-09T02:00:00Z", status: "published", expected: 3 });
      await run(owner, { mode, workflow: "w-5", startedAt: "2026-12-09T02:00:00Z", status: "validated", expected: 1 });
      // 0건 발행 회차: 발행됐지만 생산적이지 않다.
      await run(owner, { mode, workflow: "w-6", startedAt: "2026-12-09T02:10:00Z", status: "published", expected: 0 });
      // 아직 끝 기록이 없는 마지막 회차. 목록 run은 발행 대기, 상세 run은 수집 중이고 시작 시각이 같다(#391).
      await run(owner, { mode, workflow: "w-7", startedAt: "2026-12-09T02:50:00Z", status: "validated", expected: 12 });
      await run(owner, { mode, workflow: "w-7", startedAt: "2026-12-09T02:50:00Z", status: "running", expected: 0 });
      // 관측 시각 뒤에 시작한 run은 읽지 않는다.
      await run(owner, { mode, workflow: "w-future", startedAt: "2026-12-09T04:00:00Z", status: "published", expected: 5 });

      await violation(owner, { key: "productive-freshness:poll-open", firstSeenAt: "2026-12-09T02:30:00Z" });
      await violation(owner, { key: "capture-freshness", firstSeenAt: "2026-12-09T02:40:00Z" });
      await violation(owner, { key: "item-vocabulary-gap", firstSeenAt: "2026-12-09T02:45:00Z", severity: "normal" });
      await violation(owner, { key: "zero-yield-run:poll-open", firstSeenAt: "2026-12-01T00:00:00Z", resolvedAt: "2026-12-02T00:00:00Z" });

      const reader = readerOf(api);
      const empty = await reader.readBoard(wednesdayNoon);
      expect(empty.lastEvaluationAt).toBeNull();
      await owner`
        insert into monitoring.round
          (observed_at, environment, runs_started_1h, runs_failed_1h, auctions_published_1h, open_auctions_now,
           backfill_windows_incomplete, violations_open, check_duration_ms)
        values ('2026-12-09T02:55:00Z', 'prod', '{}', '{}', 0, 0, 0, 3, 10)`;

      const board = await reader.readBoard(wednesdayNoon);
      const pollOpen = board.sources.find((source) => source.mode === mode);
      expect(board.sources.map((source) => source.mode)).toEqual(
        expect.arrayContaining(["poll-open", "poll-results", "daily-reconcile", "backfill", "replay"]),
      );
      expect(board.lastEvaluationAt?.toString()).toBe("2026-12-09T02:55:00Z");
      expect(pollOpen?.inJudgeWindow).toBe(true);
      // run_id 순서와 상관없이 수집 중인 run이 있으면 수집 중이다.
      expect(pollOpen?.lastTick).toMatchObject({ outcome: "unfinished", workflowName: "w-7", runStatus: "running" });
      expect(pollOpen?.lastPublishedTick).toMatchObject({ workflowName: "w-6", publishedCount: 0, productive: false });
      // 평가기 정의: 발행됐고 기대 건수가 0보다 큰 run의 가장 늦은 시작(기간 제한 없음).
      expect(pollOpen?.lastProductiveAt?.toString()).toBe("2026-12-09T02:00:00Z");
      expect(pollOpen?.emptyPublishedRunsSinceProductive).toBe(1);
      // w-6 앞의 발행 회차 w-5(3)·w-3(2)·w-2(10)·w-1(1)·w-old(99). 중앙값은 기간으로 자르지 않는다.
      expect(pollOpen?.previousPublishedSampleSize).toBe(5);
      expect(String(pollOpen?.previousPublishedMedian)).toBe("3.0");
      expect(pollOpen?.lastFailedTick).toMatchObject({ workflowName: "w-4", failureCategory: "SOURCE_CONTRACT" });
      expect(pollOpen?.failedTicks7d).toBe(1);
      // 이름 없는 옛 잔여는 따로 센다. 예약 실행의 끝 기록 없는 회차는 지금 도는 w-7 하나다.
      expect(pollOpen?.unfinishedTickCount).toBe(1);
      expect(pollOpen?.oldestUnfinishedTick).toMatchObject({ workflowName: "w-7", runStatus: "running" });
      expect(pollOpen?.unnamedUnfinishedRunCount).toBe(1);
      // 신선도로 판정하지 않는 모드(poll-results의 신선도 기준은 비어 있다)는 창 안팎을 말하지 않는다.
      expect(board.sources.find((source) => source.mode === "poll-results")?.inJudgeWindow).toBeNull();
      // critical 먼저, 그 안에서 최근에 처음 본 것부터. 닫힌 위반은 싣지 않는다.
      expect(board.openViolationTotal).toBe(3);
      expect(board.openViolations.map((open) => open.violationKey)).toEqual([
        "capture-freshness",
        "productive-freshness:poll-open",
        "item-vocabulary-gap",
      ]);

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
        [null, "unfinished"],
        ["w-old", "published"],
      ]);
      expect(detail?.ticks[2]).toMatchObject({ publishedCount: 3, expectedCount: 3, productive: true });
      expect(detail?.ticks[2]?.runIds).toHaveLength(2);
      expect(await reader.readSource(32_768n, wednesdayNoon)).toBeNull();
    });
  });

  test("발행 회차가 15개를 넘으면 이력은 30일 창으로 자르고 창 밖의 끝 기록 없는 run은 요약에만 남긴다", async () => {
    await withDatabase(async ({ owner, api }) => {
      await grantCollectionMonitorRead(owner);
      const mode = "daily-reconcile";
      await run(owner, { mode, workflow: "d-old", startedAt: "2026-09-01T00:00:00Z", status: "published", expected: 7 });
      await run(owner, { mode, workflow: null, startedAt: "2026-09-02T00:00:00Z", status: "validated", expected: 7 });
      for (let day = 0; day < 16; day += 1) {
        const startedAt = Temporal.Instant.from("2026-11-20T00:00:00Z").add({ hours: 24 * day }).toString();
        await run(owner, { mode, workflow: `d-${day}`, startedAt, status: "published", expected: 4 });
      }

      const reader = readerOf(api);
      const board = await reader.readBoard(wednesdayNoon);
      const daily = board.sources.find((source) => source.mode === mode);
      expect(daily?.unfinishedTickCount).toBe(0);
      expect(daily?.oldestUnfinishedTick).toBeNull();
      expect(daily?.unnamedUnfinishedRunCount).toBe(1);
      expect(board.openViolationTotal).toBe(0);
      expect(board.openViolations).toEqual([]);

      const detail = await reader.readSource(daily?.collectionSourceId ?? 0n, wednesdayNoon);
      expect(detail?.ticks).toHaveLength(16);
      expect(detail?.ticks.map((tick) => tick.workflowName)).not.toContain("d-old");
    });
  });

  test("임시 PostgreSQL 컨테이너를 남기지 않는다", async () => {
    await expectOwnedContainersCleanedUp();
  });
});

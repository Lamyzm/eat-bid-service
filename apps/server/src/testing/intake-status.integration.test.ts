import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { disposableDatabase, type TestSql } from "../../fixtures/disposable-database.fixture";
import { ReadIntakeStatus } from "../modules/operations/application/intake-status";
import {
  DrizzleIntakeStatusReader,
  type IntakeStatusDatabase,
} from "../modules/operations/infrastructure/drizzle/drizzle-intake-status-reader";

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({
  task: "917-intake-status",
  migrationApplyCount: 1,
  seed: async () => undefined,
});

// 2026-12-14(월) 10:30 KST. 업무 시간이고 poll-open(평일 9~16시)·poll-results(평일 9~12시) 판정 창 안이다.
const asOf = Temporal.Instant.from("2026-12-14T01:30:00Z");

let runSequence = 0;

function minutesBefore(minutes: number): string {
  return asOf.subtract({ minutes }).toString();
}

/** 합성 run 한 줄. 상태별 DB check(`run_terminal_metadata`·`run_published_count_matches_expected`)를 만족하게 채운다. */
async function run(
  owner: TestSql,
  input: {
    readonly mode: string;
    readonly workflow: string | null;
    readonly startedAt: string;
    readonly endedAt?: string;
    readonly status: "published" | "validated" | "running" | "planned" | "failed";
    /** 발행이 마지막 묶음을 반영한 시각이다. 적으면 발행도 심는다. run의 `endedAt`은 반영을 시작한 시각이다. */
    readonly finishedAt?: string;
  },
): Promise<void> {
  runSequence += 1;
  const id = `00000000-0000-4000-8000-${runSequence.toString().padStart(12, "0")}`;
  const terminal = input.status === "published" || input.status === "failed";
  const ended = terminal ? input.endedAt ?? Temporal.Instant.from(input.startedAt).add({ minutes: 5 }).toString() : null;
  await owner`
    insert into ingest.run
      (run_id, mode, status, build_sha, parser_version, workflow_name, started_at, ended_at, failure_category,
       expected_count, captured_count, published_count, excluded_count)
    values (${id}::uuid, ${input.mode}, ${input.status}, ${"a".repeat(40)}, 'eat-parser-1', ${input.workflow},
      ${input.startedAt}::timestamptz, ${ended}::timestamptz, ${input.status === "failed" ? "SOURCE_CONTRACT" : null},
      1, 1, ${input.status === "published" ? 1 : 0}, 0)`;
  if (input.finishedAt === undefined) return;
  await owner`
    insert into ingest.publication
      (publication_id, run_id, status, validated_at, activated_at, expected_count, normalized_count, published_count, canonical_fingerprint,
       projector_version, projected_member_count, projection_progressed_at)
    values (${id}::uuid, ${id}::uuid, 'published', ${ended}::timestamptz, ${ended}::timestamptz, 1, 1, 1, ${"c".repeat(64)}, 'projector-1', 1,
      ${input.finishedAt}::timestamptz)`;
}

async function activeBuild(owner: TestSql, martName: string, startedAt?: string): Promise<string> {
  const release = `00000000-0000-4000-9000-${(runSequence += 1).toString().padStart(12, "0")}`;
  await owner`
    insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
    values (${release}::uuid, ${`eat-${release}`}, ${`release-${release}`}, 'planned', now())`;
  const [built] = await owner<{ build_id: string }[]>`
    insert into mart.build (mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
    values (${martName}, ${release}::uuid, 'mart-r1', ${"a".repeat(40)}, null, 'building', coalesce(${startedAt ?? null}::timestamptz, now()),
      coalesce(${startedAt ?? null}::timestamptz, now()))
    returning build_id::text`;
  const buildId = built?.build_id ?? "";
  await owner`update mart.build set status = 'verified', computed_at = now(), row_count = 0 where build_id = ${buildId}::bigint`;
  await owner`update mart.build set status = 'active', activated_at = now() where build_id = ${buildId}::bigint`;
  return buildId;
}

/** 배포 권한 파일(db-provisioning.sql)이 준 권한만으로 읽는다 — api 역할 연결이다. */
function useCaseOf(api: TestSql): ReadIntakeStatus {
  const reader = new DrizzleIntakeStatusReader(drizzle({ client: api }) as unknown as IntakeStatusDatabase);
  return new ReadIntakeStatus(reader, fixedClock(asOf));
}

describe("수집 표지 reader·판정(PostgreSQL)", () => {
  test("run 없음·도는 중·늦음·replay 뺌·한 workflow 여러 run을 api 역할 권한으로 판정한다", async () => {
    await withDatabase(async ({ owner, api }) => {
      const status = async () => Effect.runPromise(useCaseOf(api).execute());
      const reset = async () => owner`truncate table ingest.run cascade`;

      // run 없음: 수집 기준 행은 있으니 판정은 하고, 업무 시간 안이라 늦음이다. 활성 build도 아직 없다.
      const empty = await status();
      expect(empty.notices).toEqual({ state: "late", lastPublishedAt: null, runningSince: null });
      expect(empty.results.state).toBe("late");
      expect(empty.visible).toEqual({ openAuctionBuildId: null, roundSummaryBuildId: null, noticesThrough: null, resultsThrough: null });
      expect(empty.asOf.equals(asOf)).toBe(true);

      // 도는 중: 마지막 발행이 50분 전이어도 20분 전에 시작한 회차가 돌면 수집 중이다.
      await run(owner, { mode: "poll-open", workflow: "o-1", startedAt: minutesBefore(60), endedAt: minutesBefore(50), status: "published" });
      await run(owner, { mode: "poll-open", workflow: "o-2", startedAt: minutesBefore(20), status: "running" });
      const collecting = await status();
      expect(collecting.notices.state).toBe("collecting");
      expect(collecting.notices.lastPublishedAt?.toString()).toBe(minutesBefore(50));
      expect(collecting.notices.runningSince?.toString()).toBe(minutesBefore(20));

      // 늦음: 도는 회차가 90분을 넘었다.
      await reset();
      await run(owner, { mode: "poll-open", workflow: "o-1", startedAt: minutesBefore(130), endedAt: minutesBefore(125), status: "published" });
      await run(owner, { mode: "poll-open", workflow: "o-2", startedAt: minutesBefore(95), status: "running" });
      const overdue = await status();
      expect(overdue.notices).toMatchObject({ state: "late" });
      expect(overdue.notices.runningSince?.toString()).toBe(minutesBefore(95));

      // 늦게 시작한 회차가 끝났으면 그 앞의 끝 기록 없는 회차는 죽은 잔여라 도는 회차로 보지 않는다. 이름 없는 끝 기록 없는 run도 아니다.
      await reset();
      await run(owner, { mode: "poll-open", workflow: "o-stuck", startedAt: minutesBefore(300), status: "running" });
      await run(owner, { mode: "poll-open", workflow: null, startedAt: minutesBefore(10), status: "validated" });
      await run(owner, { mode: "poll-open", workflow: "o-3", startedAt: minutesBefore(15), endedAt: minutesBefore(10), status: "published" });
      const leftovers = await status();
      expect(leftovers.notices).toMatchObject({ state: "fresh", runningSince: null });

      // 뺀 mode(daily-reconcile·watch·replay·backfill)는 어느 갈래 판정에도 들지 않는다(#949 전까지 대응표 `INTAKE_LANE_MODES`).
      // 모드마다 방금 발행한 회차와 지금 도는 회차를 둘 다 두어도 갈래는 마지막 수집도 도는 회차도 보지 않는다.
      // watch는 수집 기준 행이 없어도, 있어도 빠져야 하므로 기준 행을 일부러 더한다.
      await reset();
      await owner`
        insert into ingest.collection_source
          (source, mode, expected_interval_minutes, min_items, judge_weekdays_only, judge_start_hour, judge_end_hour, rule_version, evidence)
        values ('eat', 'watch', 2, 0, false, null, null, 'test', '시험용 감시 줄 기준 행')`;
      for (const mode of ["daily-reconcile", "watch", "replay", "backfill"]) {
        await run(owner, { mode, workflow: `${mode}-done`, startedAt: minutesBefore(20), endedAt: minutesBefore(1), status: "published" });
        await run(owner, { mode, workflow: `${mode}-now`, startedAt: minutesBefore(5), status: "running" });
      }
      const excluded = await status();
      expect(excluded.notices).toEqual({ state: "late", lastPublishedAt: null, runningSince: null });
      expect(excluded.results).toEqual({ state: "late", lastPublishedAt: null, runningSince: null });
      // 갈래에 든 모드가 하나 돌기 시작하면 그 갈래만 바뀐다 — 위 결과가 "아무것도 못 읽음"이 아니었다는 대조다.
      await run(owner, { mode: "poll-results", workflow: "p-0", startedAt: minutesBefore(3), status: "running" });
      const control = await status();
      expect(control.results.state).toBe("collecting");
      expect(control.notices.state).toBe("late");
      await owner`delete from ingest.collection_source where mode = 'watch'`;

      // 한 workflow 여러 run: 같은 예약 실행이 남긴 발행 run과 끝 기록 없는 짝 행(#391)은 끝난 회차 하나다.
      await reset();
      await run(owner, { mode: "poll-results", workflow: "p-1", startedAt: minutesBefore(40), endedAt: minutesBefore(35), status: "published" });
      await run(owner, { mode: "poll-results", workflow: "p-1", startedAt: minutesBefore(40), status: "validated" });
      // 도는 workflow 하나가 run 둘(목록 run 발행 대기, 상세 run 수집 중)을 남겨도 회차 하나이고 시작은 가장 이른 run이다.
      await run(owner, { mode: "poll-open", workflow: "o-9", startedAt: minutesBefore(12), status: "validated" });
      await run(owner, { mode: "poll-open", workflow: "o-9", startedAt: minutesBefore(11), status: "running" });
      const paired = await status();
      // 개찰 결과는 poll-results와 poll-open 둘이다. poll-open이 돌고 있어 수집 중이다.
      expect(paired.results.state).toBe("collecting");
      expect(paired.results.lastPublishedAt?.toString()).toBe(minutesBefore(35));
      expect(paired.results.runningSince?.toString()).toBe(minutesBefore(12));
      expect(paired.notices.runningSince?.toString()).toBe(minutesBefore(12));

      // 관측 시각 뒤에 끝난 발행은 보지 않는다 — 같은 시각으로 두 번 읽으면 같은 답이어야 한다.
      await run(owner, { mode: "poll-results", workflow: "p-future", startedAt: minutesBefore(5), endedAt: asOf.add({ minutes: 1 }).toString(), status: "published" });
      expect((await status()).results.lastPublishedAt?.toString()).toBe(minutesBefore(35));

      // 활성 build는 화면이 읽는 두 mart의 것만 싣는다.
      const openAuction = await activeBuild(owner, "open_auction_snapshot");
      const roundSummary = await activeBuild(owner, "org_round_summary");
      await activeBuild(owner, "eligibility_round");
      expect((await status()).visible).toMatchObject({ openAuctionBuildId: BigInt(openAuction), roundSummaryBuildId: BigInt(roundSummary) });

      // 수집 기준 행이 없으면 그 갈래는 판정 근거가 없어 unknown이다.
      await owner`delete from ingest.collection_source where mode = 'poll-results'`;
      await owner`delete from ingest.collection_source where mode = 'poll-open'`;
      const unconfigured = await status();
      expect(unconfigured.notices.state).toBe("unknown");
      expect(unconfigured.results.state).toBe("unknown");
    });
  }, 180_000);

  test("화면이 반영한 시각은 새 공고면 build 계산 앞에 끝난 회차까지, 개찰 결과면 build 뒤라도 발행을 끝낸 마지막 회차까지이고 재처리로는 바뀌지 않는다(#1243, #1344)", async () => {
    await withDatabase(async ({ owner, api }) => {
      await owner`truncate table ingest.run cascade`;
      const kst = (time: string) => Temporal.PlainDateTime.from(`2026-12-14T${time}`).toZonedDateTime("Asia/Seoul").toInstant().toString();
      // 결과 회차는 08:30에 반영을 시작해 08:31에 끝냈다. 09:05에 끝난 재처리가 09:10에 회차 요약 build를 세웠다.
      await run(owner, { mode: "poll-results", workflow: "r-0825", startedAt: kst("08:25:00"), endedAt: kst("08:30:00"), finishedAt: kst("08:31:00"), status: "published" });
      await run(owner, { mode: "replay", workflow: "replay-1", startedAt: kst("08:40:00"), endedAt: kst("09:05:00"), finishedAt: kst("09:06:00"), status: "published" });
      // 새 공고 갈래는 정리 회차도 화면 줄을 싣는 회차다.
      await run(owner, { mode: "daily-reconcile", workflow: "reconcile-1", startedAt: kst("05:00:00"), endedAt: kst("07:10:00"), status: "published" });
      await activeBuild(owner, "org_round_summary", kst("09:10:00"));
      await activeBuild(owner, "open_auction_snapshot", kst("07:15:00"));

      const status = async () => Effect.runPromise(useCaseOf(api).execute());

      // 결과 수집이 멈춘 동안에는 재처리로 build가 서도 이 시각이 그대로다.
      const stopped = await status();
      expect([stopped.visible.resultsThrough?.toString(), stopped.visible.noticesThrough?.toString()]).toEqual([kst("08:31:00"), kst("07:10:00")]);

      // build 뒤에 끝난 결과 회차도 화면이 바로 읽는다. 마지막 회차(`lastPublishedAt`)는 반영을 시작한 시각이라 1분 앞이다.
      await run(owner, { mode: "poll-results", workflow: "r-0915", startedAt: kst("09:15:00"), endedAt: kst("09:20:00"), finishedAt: kst("09:21:00"), status: "published" });
      const collected = await status();
      expect([collected.visible.resultsThrough?.toString(), collected.results.lastPublishedAt?.toString()]).toEqual([kst("09:21:00"), kst("09:20:00")]);
      expect(collected.visible.noticesThrough?.toString()).toBe(kst("07:10:00"));
    });
  }, 120_000);

  test("임시 PostgreSQL 컨테이너를 남기지 않는다", async () => {
    await expectOwnedContainersCleanedUp();
  });
});

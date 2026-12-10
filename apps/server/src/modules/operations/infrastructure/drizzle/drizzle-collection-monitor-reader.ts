/**
 * @module 책임: 운영자 수집 관제 port를 수집 기준·회차·위반 SQL 실행과 행 매핑으로 구현한다(ADR 0092, #574).
 *
 * 매핑은 좁히기만 한다. 원장 값이 계약 밖이면(모르는 회차 결과·심각도) 추측해 메우지 않고 예외로 올려 503이 되게 한다 — 화면이
 * 틀린 상태를 정상처럼 보이는 것보다 읽지 못했다고 말하는 편이 낫다(AGENTS 3).
 */
import { canonicalDecimal, type Temporal } from "@eatbid/domain";
import type { SQL } from "drizzle-orm";

import { identifier, instantOf, rows } from "../../../account/infrastructure/drizzle/account-sql";
import type {
  CollectionBoardRecord,
  CollectionFailedTickRecord,
  CollectionMonitorReader,
  CollectionPublishedTickRecord,
  CollectionSourceDetailRecord,
  CollectionSourceSummaryRecord,
  CollectionTickRecord,
  CollectionUnfinishedTickRecord,
  MonitoringViolationRecord,
} from "../../application/collection-monitor-reader";
import {
  collectionSummaryQuery,
  collectionTicksQuery,
  lastEvaluationQuery,
  openViolationsQuery,
} from "./collection-monitor-sql";

export interface CollectionMonitorDatabase {
  execute(query: SQL): Promise<unknown>;
}

/** 상한은 계약(`maxCollectionTicks` 등)과 같은 값이다. application이 계약을 import하지 않으므로 여기 숫자로 둔다. */
const TICK_LIMIT = 150;
const OPEN_VIOLATION_LIMIT = 200;

type TickJson = Readonly<{
  outcome: string;
  workflow_name: string | null;
  run_ids: readonly string[];
  started_at: string;
  ended_at: string | null;
  published_count: string;
  excluded_count: string;
  expected_count: string;
  productive: boolean;
  failure_category: string | null;
  latest_status: string;
}>;

type SummaryRow = Readonly<{
  collection_source_id: string;
  source: string;
  mode: string;
  expected_interval_minutes: number;
  min_items: number;
  productive_stale_after_minutes: number | null;
  productive_stale_min_runs: number;
  judge_weekdays_only: boolean;
  judge_start_hour: number | null;
  judge_end_hour: number | null;
  rule_version: string;
  evidence: string;
  in_judge_window: boolean | null;
  last_tick: TickJson | null;
  last_published_tick: TickJson | null;
  last_productive_at: string | null;
  empty_published_runs_since_productive: number;
  previous_published_median: string | null;
  previous_published_sample_size: number;
  last_failed_tick: TickJson | null;
  failed_ticks_7d: number;
  unfinished_tick_count: number;
  oldest_unfinished_tick: TickJson | null;
  unnamed_unfinished_run_count: number;
}>;

type ViolationRow = Readonly<{
  violation_id: string;
  violation_key: string;
  expectation_key: string;
  severity: string;
  title: string;
  detail: string;
  runbook: string;
  first_seen_at: string;
  last_seen_at: string;
  observation: string;
  last_notified_at: string | null;
  open_total: number;
}>;

/** run 건수 열은 bigint다. 계약의 개수는 PostgreSQL integer 범위라 그 밖이면 읽지 않는다. */
function count(value: string): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 2_147_483_647) throw new RangeError("Run count is out of range");
  return parsed;
}

function ended(json: TickJson): Temporal.Instant {
  if (json.ended_at === null) throw new TypeError("Terminal tick has no end time");
  return instantOf(json.ended_at);
}

export function tickOf(json: TickJson): CollectionTickRecord {
  if (json.outcome === "published") return publishedOf(json);
  if (json.outcome === "failed") return failedOf(json);
  if (json.outcome === "unfinished") return unfinishedOf(json);
  throw new TypeError(`Unknown tick outcome ${json.outcome}`);
}

function unfinishedOf(json: TickJson): CollectionUnfinishedTickRecord {
  if (json.outcome !== "unfinished") throw new TypeError("Tick is not unfinished");
  const status = json.latest_status;
  // 끝 기록이 없는 회차의 가장 늦은 run은 이 셋 중 하나여야 한다. 모르는 상태를 셋 중 하나로 메우지 않는다.
  if (status !== "planned" && status !== "running" && status !== "validated") throw new TypeError(`Unknown run status ${status}`);
  return { outcome: "unfinished", workflowName: json.workflow_name, runIds: json.run_ids, startedAt: instantOf(json.started_at), runStatus: status };
}

function publishedOf(json: TickJson): CollectionPublishedTickRecord {
  if (json.outcome !== "published") throw new TypeError("Tick is not published");
  return {
    outcome: "published",
    workflowName: json.workflow_name,
    runIds: json.run_ids,
    startedAt: instantOf(json.started_at),
    endedAt: ended(json),
    publishedCount: count(json.published_count),
    excludedCount: count(json.excluded_count),
    expectedCount: count(json.expected_count),
    productive: json.productive,
  };
}

function failedOf(json: TickJson): CollectionFailedTickRecord {
  // DB check(`run_terminal_metadata`)가 실패 run에 분류를 강제한다. 비어 있으면 원장이 깨진 것이다.
  if (json.outcome !== "failed" || json.failure_category === null) throw new TypeError("Tick is not a categorized failure");
  return {
    outcome: "failed",
    workflowName: json.workflow_name,
    runIds: json.run_ids,
    startedAt: instantOf(json.started_at),
    endedAt: ended(json),
    failureCategory: json.failure_category,
  };
}

export function summaryOf(row: SummaryRow): CollectionSourceSummaryRecord {
  return {
    collectionSourceId: identifier(row.collection_source_id),
    source: row.source,
    mode: row.mode,
    expectation: {
      ruleVersion: row.rule_version,
      evidence: row.evidence,
      expectedIntervalMinutes: row.expected_interval_minutes,
      minItems: row.min_items,
      productiveStaleAfterMinutes: row.productive_stale_after_minutes,
      productiveStaleMinRuns: row.productive_stale_min_runs,
      judgeWeekdaysOnly: row.judge_weekdays_only,
      judgeStartHour: row.judge_start_hour,
      judgeEndHour: row.judge_end_hour,
    },
    inJudgeWindow: row.in_judge_window,
    lastTick: row.last_tick === null ? null : tickOf(row.last_tick),
    lastPublishedTick: row.last_published_tick === null ? null : publishedOf(row.last_published_tick),
    lastProductiveAt: row.last_productive_at === null ? null : instantOf(row.last_productive_at),
    emptyPublishedRunsSinceProductive: row.empty_published_runs_since_productive,
    previousPublishedMedian: row.previous_published_median === null ? null : canonicalDecimal(row.previous_published_median, 1),
    previousPublishedSampleSize: row.previous_published_sample_size,
    lastFailedTick: row.last_failed_tick === null ? null : failedOf(row.last_failed_tick),
    failedTicks7d: row.failed_ticks_7d,
    unfinishedTickCount: row.unfinished_tick_count,
    oldestUnfinishedTick: row.oldest_unfinished_tick === null ? null : unfinishedOf(row.oldest_unfinished_tick),
    unnamedUnfinishedRunCount: row.unnamed_unfinished_run_count,
  };
}

export function violationOf(row: ViolationRow): MonitoringViolationRecord {
  if (row.severity !== "critical" && row.severity !== "normal") throw new TypeError(`Unknown severity ${row.severity}`);
  if (row.observation !== "observed" && row.observation !== "unobserved") {
    throw new TypeError(`Unknown observation ${row.observation}`);
  }
  return {
    violationId: identifier(row.violation_id),
    violationKey: row.violation_key,
    expectationKey: row.expectation_key,
    severity: row.severity,
    title: row.title,
    detail: row.detail,
    runbook: row.runbook,
    firstSeenAt: instantOf(row.first_seen_at),
    lastSeenAt: instantOf(row.last_seen_at),
    observation: row.observation,
    lastNotifiedAt: row.last_notified_at === null ? null : instantOf(row.last_notified_at),
  };
}

export class DrizzleCollectionMonitorReader implements CollectionMonitorReader {
  constructor(private readonly database: CollectionMonitorDatabase) {}

  async readBoard(observedAt: Temporal.Instant): Promise<CollectionBoardRecord> {
    const [summaries, violations, evaluation] = await Promise.all([
      this.database.execute(collectionSummaryQuery(observedAt, null)),
      this.database.execute(openViolationsQuery(OPEN_VIOLATION_LIMIT)),
      this.database.execute(lastEvaluationQuery),
    ]);
    const open = rows<ViolationRow>(violations);
    const lastEvaluationAt = rows<Readonly<{ last_evaluation_at: string | null }>>(evaluation)[0]?.last_evaluation_at ?? null;
    return {
      sources: rows<SummaryRow>(summaries).map(summaryOf),
      lastEvaluationAt: lastEvaluationAt === null ? null : instantOf(lastEvaluationAt),
      // 창 함수로 센 전체 수다. 열린 위반이 없으면 행도 없으니 0이다.
      openViolationTotal: open[0]?.open_total ?? 0,
      openViolations: open.map(violationOf),
    };
  }

  async readSource(
    collectionSourceId: bigint,
    observedAt: Temporal.Instant,
  ): Promise<CollectionSourceDetailRecord | null> {
    const summaryRow = rows<SummaryRow>(await this.database.execute(collectionSummaryQuery(observedAt, collectionSourceId)))[0];
    if (summaryRow === undefined) return null;
    const ticks = await this.database.execute(collectionTicksQuery(collectionSourceId, observedAt, TICK_LIMIT));
    return {
      summary: summaryOf(summaryRow),
      ticks: rows<Readonly<{ tick: TickJson }>>(ticks).map((row) => tickOf(row.tick)),
    };
  }
}

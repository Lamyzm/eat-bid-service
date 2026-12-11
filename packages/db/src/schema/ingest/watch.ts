/**
 * @module 책임: 감시 줄(ADR 0115 결정 3)의 운영 상태 표 셋 — 회차 기록 `watch_tick`, 멈춤·물러서기 스위치
 * `watch_control`, 공고 단위 실패 수 `attempt_watch_call` — 을 소유한다.
 *
 * 왜 run 상태를 늘리지 않고 회차 표를 따로 두나: 보류·멈춤 회차는 eaT를 부르지 않아 목록 run이 생기지 않는다. run에
 * `held`·`paused` 상태를 더하면 봉인·재처리 후보·20분 정리 규칙이 모두 그 상태를 알아야 한다. 회차 표는 "회차가 돌았고
 * 어떻게 끝났나"만 적고, 목록을 부른 회차만 지금처럼 run을 만든다. 감시 회차가 죽어 줄을 못 남긴 빈자리는
 * `watch-tick-gap`이 잡는다.
 *
 * 왜 `collection_source`가 아닌가: 그 표는 기대가 읽는 수집 줄 기준이라 마이그레이션으로만 바꾼다(ADR 0092 결정 4).
 * 멈춤·물러서기는 실행 중에 쓰는 운영 스위치라 다른 수명주기다.
 */
import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, index, integer, primaryKey, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

import { ingestSchema } from "../namespaces.js";
import { ingestRun } from "./run.js";
import { rawObservation } from "./evidence.js";

/** 감시 회차가 끝난 모양이다. `held`·`paused`도 성공이다 — 계획된 멈춤이 긴급을 부르지 않게 봉인으로 센다. */
export const WATCH_TICK_OUTCOMES = ["no-new", "published", "held", "paused", "failed"] as const;

export const watchTick = ingestSchema.table(
  "watch_tick",
  {
    tickId: bigint("tick_id", { mode: "bigint" }).primaryKey().generatedAlwaysAsIdentity(),
    // Argo Workflow uid다. 끝 처리(onExit)와 다음 회차의 정리가 같은 회차를 두 번 적지 않게 한다.
    workflowUid: uuid("workflow_uid").notNull().unique("watch_tick_workflow_uid_key"),
    line: varchar("line", { length: 32 }).notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }).notNull(),
    outcome: varchar("outcome", { length: 16 }).notNull(),
    // 목록을 부른 회차만 run이 있다. 새 공고가 있어 상세까지 간 회차만 상세 run이 있다.
    discoveryRunId: uuid("discovery_run_id"),
    detailRunId: uuid("detail_run_id"),
    newCount: integer("new_count").notNull(),
    // 이 회차가 eaT에 보낸 HTTP 요청 수(warmup·목록 쪽·상세)다. 하루 호출량과 정시 수집과의 중복을 센다.
    sourceCalls: integer("source_calls").notNull(),
    // 실패 회차의 run 실패 범주다. 파드가 죽어 범주를 모르면 null이다.
    failureCategory: varchar("failure_category", { length: 32 }),
  },
  (table) => [
    foreignKey({ name: "watch_tick_discovery_run_fkey", columns: [table.discoveryRunId], foreignColumns: [ingestRun.runId] }),
    foreignKey({ name: "watch_tick_detail_run_fkey", columns: [table.detailRunId], foreignColumns: [ingestRun.runId] }),
    // watch-tick-gap과 아침·저녁 보고는 최근 끝난 회차만 읽는다.
    index("watch_tick_line_ended_idx").on(table.line, table.endedAt),
    check("watch_tick_line_allowed", sql`${table.line} in ('watch')`),
    check("watch_tick_outcome_allowed", sql`${table.outcome} in ('no-new', 'published', 'held', 'paused', 'failed')`),
    check("watch_tick_chronology", sql`${table.endedAt} >= ${table.startedAt}`),
    check("watch_tick_counts_nonnegative", sql`${table.newCount} >= 0 and ${table.sourceCalls} >= 0`),
    // 보류·멈춤 회차는 eaT를 부르지 않는다.
    check(
      "watch_tick_idle_calls_nothing",
      sql`${table.outcome} not in ('held', 'paused') or (${table.discoveryRunId} is null and ${table.detailRunId} is null and ${table.sourceCalls} = 0)`,
    ),
    check(
      "watch_tick_published_has_detail_run",
      sql`${table.outcome} <> 'published' or ${table.detailRunId} is not null`,
    ),
    check("watch_tick_category_only_on_failure", sql`${table.outcome} = 'failed' or ${table.failureCategory} is null`),
  ],
);

export const watchControl = ingestSchema.table(
  "watch_control",
  {
    line: varchar("line", { length: 32 }).primaryKey(),
    // 잠깐 멈춤이다. 2시간 상한이라 잊어도 저절로 풀린다. 쓰는 길은 entrypoint `watch-pause` 하나다.
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    pausedUntil: timestamp("paused_until", { withTimezone: true }),
    pausedBy: text("paused_by"),
    pauseReason: text("pause_reason"),
    // 공용 보류(ADR 0055)가 열린 시각이다. 이 값이 있고 사람 확인이 그 뒤가 아니면 감시 줄은 10분 주기로 물러선다.
    backoffSince: timestamp("backoff_since", { withTimezone: true }),
    // 사람이 보류 원인을 확인하고 2분으로 돌려보낸 시각이다. `watch-pause --ack`만 쓴다.
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    acknowledgedBy: text("acknowledged_by"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    check("watch_control_line_allowed", sql`${table.line} in ('watch')`),
    check(
      "watch_control_pause_complete",
      sql`(${table.pausedUntil} is null) = (${table.pausedAt} is null) and (${table.pausedUntil} is null or (${table.pausedBy} is not null and ${table.pauseReason} is not null))`,
    ),
    // 멈춤은 연 시각에서 2시간을 넘지 못한다(ADR 0115 결정 3).
    check(
      "watch_control_pause_bounded",
      sql`${table.pausedUntil} is null or (${table.pausedUntil} > ${table.pausedAt} and ${table.pausedUntil} <= ${table.pausedAt} + interval '2 hours')`,
    ),
    check(
      "watch_control_ack_complete",
      sql`(${table.acknowledgedAt} is null) = (${table.acknowledgedBy} is null)`,
    ),
  ],
);

export const attemptWatchCall = ingestSchema.table(
  "attempt_watch_call",
  {
    sourceSystem: varchar("source_system", { length: 64 }).notNull(),
    externalBidId: text("external_bid_id").notNull(),
    // 봉인·발행까지 가지 못했더라도 공고 단위 원인(404, 레코드 범위 격리)이 붙은 감시 회차 수다. 세 번이면 감시 줄은 그
    // 공고를 놓고 정시 수집·재대조에 맡긴다. 시스템 범주 실패 회차는 세지 않는다.
    failedCount: integer("failed_count").notNull(),
    // 마지막으로 센 회차와 그 원인이 붙은 관측이다. 관측이 있어야 센다 — 해석이 관측보다 앞서지 않게.
    lastRunId: uuid("last_run_id").notNull(),
    lastObservationId: bigint("last_observation_id", { mode: "bigint" }).notNull(),
    lastReasonCode: varchar("last_reason_code", { length: 64 }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    // 원천 키다. 처음 실패한 순간에는 core 회차가 없을 수 있다(AGENTS 2, attempt_first_seen과 같은 쌍).
    primaryKey({ name: "attempt_watch_call_pkey", columns: [table.sourceSystem, table.externalBidId] }),
    foreignKey({ name: "attempt_watch_call_last_run_fkey", columns: [table.lastRunId], foreignColumns: [ingestRun.runId] }),
    foreignKey({
      name: "attempt_watch_call_last_observation_fkey",
      columns: [table.lastObservationId],
      foreignColumns: [rawObservation.observationId],
    }),
    check("attempt_watch_call_count_positive", sql`${table.failedCount} > 0`),
  ],
);

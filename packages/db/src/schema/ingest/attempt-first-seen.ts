/**
 * @module 책임: 공고 원천 키마다 "우리 목록에서 처음 본 회차·시각"을 `ingest.attempt_first_seen`으로 소유한다.
 *
 * 왜 표인가: 목록에 어떤 공고가 있었는지는 R2 목록 원문에만 있고 DB에는 상세를 부른 공고만 남는다. 처음 본 시각을
 * 원문에서 다시 만들려면 회차마다 수백 MB 목록을 다시 읽어야 한다. 그래서 discover가 목록을 다 읽은 순간 한 번만
 * 적는다(ADR 0115 결정 2). 끝에서 끝까지 지연의 "감지" 시각이고, ADR 0114 결정 3의 "공고의 첫 관측"도 이 값이다.
 *
 * 왜 원천 키(`source_system`, `external_bid_id`)인가: 처음 본 순간에는 core 회차가 아직 없다. core의
 * `auction_attempt`가 받는 키와 같은 쌍이라 view가 그 unique 제약으로 잇는다(AGENTS 2).
 */
import { sql } from "drizzle-orm";
import { bigint, boolean, check, foreignKey, index, primaryKey, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

import { ingestSchema } from "../namespaces.js";
import { ingestRun } from "./run.js";
import { rawObservation } from "./evidence.js";

export const attemptFirstSeen = ingestSchema.table(
  "attempt_first_seen",
  {
    sourceSystem: varchar("source_system", { length: 64 }).notNull(),
    externalBidId: text("external_bid_id").notNull(),
    // 처음 본 목록 회차와 그 공고가 실린 목록 쪽 관측이다. 관측이 있어야 "정말 그 쪽에 있었나"를 원문으로 되짚는다.
    firstRunId: uuid("first_run_id").notNull(),
    firstObservationId: bigint("first_observation_id", { mode: "bigint" }).notNull(),
    // 그 목록 쪽을 받은 시각(`raw_observation.fetched_at`)이다. 회차 시작 시각이 아니다 — 성수기 8쪽은 몇 분 걸린다.
    firstListedAt: timestamp("first_listed_at", { withTimezone: true }).notNull(),
    // 처음 본 목록 행의 입찰 시작(`BID_STRT_DT`)이다. SLO 시작점의 바닥이 "입찰 시작일 00:00"이라 함께 남긴다.
    // null은 목록 행이 칸을 비운 것이다(2026-09 census 채움률 100%라 정상은 없다).
    bidOpenedAt: timestamp("bid_opened_at", { withTimezone: true }),
    // 그 직전에 목록을 다 읽은 같은 종류의 회차다. 없으면 null — 첫 배포 직후나 긴 끊김 뒤다.
    priorRunId: uuid("prior_run_id"),
    // 직전 회차의 목록 창 안(입찰 시작일 ≤ 그 창 끝 날짜)에 이 공고가 있었는가. 참이면 직전 회차가 "창 안에 두고도
    // 못 봤다", 거짓이면 그때는 원천이 줄 수 없던 공고다(`outside-window`, ADR 0115 결정 2). 판단할 재료가 없으면 null.
    priorInWindow: boolean("prior_in_window"),
  },
  (table) => [
    primaryKey({ name: "attempt_first_seen_pkey", columns: [table.sourceSystem, table.externalBidId] }),
    // 지연 view와 평가기는 최근 7일 창으로만 읽는다(ADR 0115 결정 2).
    // 같은 표를 두 번 가리키는 FK는 drizzle-kit이 해시 이름을 붙이므로 이름을 고정한다.
    foreignKey({
      name: "attempt_first_seen_first_run_fkey",
      columns: [table.firstRunId],
      foreignColumns: [ingestRun.runId],
    }),
    foreignKey({
      name: "attempt_first_seen_prior_run_fkey",
      columns: [table.priorRunId],
      foreignColumns: [ingestRun.runId],
    }),
    foreignKey({
      name: "attempt_first_seen_first_observation_fkey",
      columns: [table.firstObservationId],
      foreignColumns: [rawObservation.observationId],
    }),
    index("attempt_first_seen_listed_idx").on(table.firstListedAt),
    check(
      "attempt_first_seen_prior_window_needs_prior_run",
      sql`${table.priorInWindow} is null or ${table.priorRunId} is not null`,
    ),
  ],
);

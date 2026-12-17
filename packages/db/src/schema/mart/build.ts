/**
 * @module 책임: mart 파생물의 빌드 정체성 원장 `mart.build`와 그 상태·계보 제약을 소유한다.
 *
 * 개별 mart 표의 열은 각자의 module이 소유하고, 여기에는 "어떤 봉인된 입력을 어떤 계산 규칙으로
 * 읽어 언제 활성화했는가"만 둔다(ADR 0034).
 */
import { bigint, check, index, integer, timestamp, unique, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { publication } from "../ingest/publication.js";
import { sourceRelease } from "../ingest/release.js";
import { martSchema } from "../namespaces.js";

// 이 목록이 곧 빌더가 존재하는 mart의 전부다. 이름을 늘리기 전에 빌더와 표가 먼저 있어야 한다.
export const martNames = [
  "org_round_summary",
  "win_rate_distribution_monthly",
  "open_auction_snapshot",
  // 학습 맞춤의 둘은 수명이 다르다. 모형 build는 회수하지 않고 값 build만 회수한다(ADR 0076 결정 2).
  "learned_pick_model",
  "learned_pick_value",
  // 확인 대상 업체의 재생 성적이다. build마다 앞 활성 build의 다른 대상 줄을 옮기고 한 대상만 새로 계산한다(ADR 0090 결정 8).
  "value_model_score",
  // 참가제한지역 축의 회차 줄과 그 기간 요약이다. 체계가 회차 요약(eaT 공고지역)과 달라 자기 build를 갖는다(ADR 0106 결정 2).
  "eligibility_round",
  // 업체 상세가 읽는 공고×업체 이력이다. 과거 기록 예약이 아니라 밤 예약(`eatbid-firm-marts`)이 하루 한 번 만든다(ADR 0099 결정 3).
  "firm_round_entry",
] as const;

export const martBuildStatuses = ["building", "verified", "active", "superseded", "failed"] as const;

/**
 * 활성 build는 `mart_build_active_key` partial unique index가 mart마다 최대 하나로 강제한다.
 * 전환이 이름 바꾸기나 파티션 ATTACH 없이 한 트랜잭션의 UPDATE 둘로 끝나는 이유이며, 동시 전환은
 * 두 번째가 이 index 위반으로 끊긴다(ADR 0034, AGENTS 10).
 */
export const martBuild = martSchema.table(
  "build",
  {
    buildId: bigint("build_id", { mode: "bigint" }).generatedAlwaysAsIdentity().primaryKey(),
    martName: varchar("mart_name", { length: 64, enum: martNames }).notNull(),
    sourceReleaseId: uuid("source_release_id")
      .notNull()
      .references(() => sourceRelease.sourceReleaseId),
    // 수동 전량 재빌드는 촉발한 발행이 없다. null은 "모른다"가 아니라 "발행이 촉발하지 않았다"이며
    // 멱등 키가 `nulls not distinct`라 같은 입력의 수동 재빌드가 둘로 갈라지지 않는다.
    publicationId: uuid("publication_id").references(() => publication.publicationId),
    calcVersion: varchar("calc_version", { length: 32 }).notNull(),
    // 배포 스탬프 BUILD_SHA다. 40자 SHA-1과 64자 hex를 모두 받는 계약을 `ingest.run`과 공유한다.
    builderVersion: varchar("builder_version", { length: 64 }).notNull(),
    // 이 build의 지역 축이 어떤 CodeScheme namespace인지다. 지역 축이 없는 mart는 null이다.
    // 열 이름이 아니라 build가 체계를 기록해야 체계가 바뀔 때 과거 build의 해석이 사후에 달라지지
    // 않는다(AGENTS 6, ADR 0034).
    regionScheme: varchar("region_scheme", { length: 64 }),
    status: varchar("status", { length: 16, enum: martBuildStatuses }).notNull(),
    asOf: timestamp("as_of", { withTimezone: true }).notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true }),
    // 행을 채운 트랜잭션의 실제 시작·끝이다. 위 시각 셋은 workflow가 한 번 찍은 값이라 mart마다 계산에 몇 분이
    // 걸렸는지 말하지 못한다(EAT-300, ADR 0060). 트랜잭션 안에서도 흐르는 `clock_timestamp()`로 DB가 찍으며,
    // 이 열이 생기기 전의 build와 채우다 끊긴 build는 null이다.
    fillStartedAt: timestamp("fill_started_at", { withTimezone: true }),
    fillFinishedAt: timestamp("fill_finished_at", { withTimezone: true }),
    // 채우기를 시작할 때 core에 회차 묶음으로 반영 중(`projecting`)이던 발행 수다(ADR 0084 결정 1). 0이 아니면 이 build는
    // 어느 창의 일부 회차만 새로 반영된 core를 읽었다는 뜻이라 `publication_id`가 "본 시점의 반영 상태"를 다 말하지
    // 못한다(정언명령 7). null은 이 열이 생기기 전의 build이거나, 채우기 거래 밖에서 core를 미리 읽어 이 시점이 읽은
    // 시점이 아닌 학습 맞춤 build다.
    projectingPublicationCount: integer("projecting_publication_count"),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
    rowCount: bigint("row_count", { mode: "bigint" }),
    // superseded build를 언제 회수해도 되는지다. 참여 수 추이가 지난 관측점을 읽는 mart만 길게 잡는다.
    retainUntil: timestamp("retain_until", { withTimezone: true }),
    failureCategory: varchar("failure_category", { length: 64 }),
  },
  (table) => [
    unique("mart_build_idempotency_key")
      .on(table.martName, table.calcVersion, table.sourceReleaseId, table.publicationId)
      .nullsNotDistinct(),
    uniqueIndex("mart_build_active_key").on(table.martName).where(sql`${table.status} = 'active'`),
    index("mart_build_mart_status_idx").on(table.martName, table.status),
    check(
      "mart_build_name_allowed",
      sql`${table.martName} in ('org_round_summary', 'win_rate_distribution_monthly', 'open_auction_snapshot',
        'learned_pick_model', 'learned_pick_value', 'value_model_score', 'eligibility_round',
        'firm_round_entry')`,
    ),
    check(
      "mart_build_status_allowed",
      sql`${table.status} in ('building', 'verified', 'active', 'superseded', 'failed')`,
    ),
    check(
      "mart_build_builder_version_build_sha",
      sql`${table.builderVersion} ~ '^([0-9a-f]{40}|[0-9a-f]{64})$'`,
    ),
    check("mart_build_row_count_nonnegative", sql`${table.rowCount} is null or ${table.rowCount} >= 0`),
    check(
      "mart_build_projecting_publication_count_nonnegative",
      sql`${table.projectingPublicationCount} is null or ${table.projectingPublicationCount} >= 0`,
    ),
    // 검증되지 않은 build는 행 수를 모른다. 상태와 계보 증거를 함께 묶어야 "검증했다고 적혀 있으나
    // 무엇을 셌는지 모르는" 행이 생기지 않는다.
    check(
      "mart_build_verified_requires_evidence",
      sql`${table.status} not in ('verified', 'active', 'superseded')
        or (${table.computedAt} is not null and ${table.rowCount} is not null)`,
    ),
    check(
      "mart_build_active_requires_activation",
      sql`${table.status} <> 'active'
        or (${table.activatedAt} is not null and ${table.failureCategory} is null and ${table.supersededAt} is null)`,
    ),
    check(
      "mart_build_superseded_requires_timestamp",
      sql`${table.status} <> 'superseded' or (${table.supersededAt} is not null and ${table.activatedAt} is not null)`,
    ),
    check(
      "mart_build_failed_requires_category",
      sql`(${table.status} = 'failed') = (${table.failureCategory} is not null)`,
    ),
    check(
      "mart_build_failed_is_never_activated",
      sql`${table.status} <> 'failed' or ${table.activatedAt} is null`,
    ),
    check(
      "mart_build_activation_chronology",
      sql`${table.activatedAt} is null or ${table.computedAt} is null or ${table.activatedAt} >= ${table.computedAt}`,
    ),
    check(
      "mart_build_fill_chronology",
      sql`${table.fillFinishedAt} is null
        or (${table.fillStartedAt} is not null and ${table.fillFinishedAt} >= ${table.fillStartedAt})`,
    ),
    check(
      "mart_build_supersession_chronology",
      sql`${table.supersededAt} is null or ${table.activatedAt} is null or ${table.supersededAt} >= ${table.activatedAt}`,
    ),
  ],
);

import { sql } from "drizzle-orm";
import {
  bigint,
  char,
  check,
  integer,
  jsonb,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { ingestSchema } from "../namespaces.js";
import { rawObservation } from "./evidence.js";
import { ingestRun } from "./run.js";

// `projecting`은 검증을 통과한 발행을 회차 묶음 거래 여럿으로 core에 반영하는 중이라는 뜻이다(ADR 0084 결정 1).
// 반영된 회차는 각각 완결이고, 창 전체의 공개 선언은 마지막 활성화 거래가 `published`로 올릴 때다.
const publicationStatuses = ["pending", "validated", "projecting", "published", "failed"] as const;

export const normalizedRecord = ingestSchema.table(
  "normalized_record",
  {
    normalizedRecordId: bigint("normalized_record_id", { mode: "bigint" }).generatedAlwaysAsIdentity().primaryKey(),
    observationId: bigint("observation_id", { mode: "bigint" })
      .notNull()
      .references(() => rawObservation.observationId),
    recordType: varchar("record_type", { length: 64 }).notNull(),
    sourceEntityId: text("source_entity_id").notNull(),
    normalizedPayload: jsonb("normalized_payload").notNull(),
    parserVersion: varchar("parser_version", { length: 128 }).notNull(),
    normalizedAt: timestamp("normalized_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    unique("normalized_record_observation_type_entity_parser_key").on(
      table.observationId,
      table.recordType,
      table.sourceEntityId,
      table.parserVersion,
    ),
  ],
);

// publish는 일부 결과를 노출하는 명령이 아니라 수량 일치·fingerprint·projector version을 모두 갖춘 원자적 gate다.
// 수량 일치는 "기대 = 발행 + 원장에 적은 제외"다(ADR 0061). 제외가 0이면 기대·정규화·발행이 모두 같아야 하는
// 이전 gate와 똑같고, 원장에 없는 결손은 여전히 통과하지 못한다.
export const publication = ingestSchema.table(
  "publication",
  {
    publicationId: uuid("publication_id").primaryKey(),
    runId: uuid("run_id")
      .notNull()
      .references(() => ingestRun.runId),
    status: varchar("status", { length: 16, enum: publicationStatuses }).notNull(),
    validatedAt: timestamp("validated_at", { withTimezone: true }),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    expectedCount: bigint("expected_count", { mode: "bigint" }).notNull(),
    normalizedCount: bigint("normalized_count", { mode: "bigint" }).notNull(),
    publishedCount: bigint("published_count", { mode: "bigint" }).notNull(),
    // 발행에서 뺀 레코드 수이며 `ingest.publication_exclusion`의 이 발행 행 수와 같다(ADR 0061). 0이면 이전과
    // 똑같이 전량 발행이다.
    excludedCount: integer("excluded_count").notNull().default(0),
    canonicalFingerprint: char("canonical_fingerprint", { length: 64 }),
    projectorVersion: varchar("projector_version", { length: 128 }),
    // 묶음 반영의 체크포인트다(ADR 0084 결정 1). manifest를 `normalized_record_id` 순으로 세운 앞에서부터 몇 구성원을
    // core에 커밋했는지이며, 묶음 쓰기와 같은 거래에서 오르므로 core 행과 어긋나지 않는다. 죽은 뒤 다음 실행이
    // 여기서부터 잇는다. 한 거래로 반영하던 이전 발행은 0으로 남는다.
    projectedMemberCount: integer("projected_member_count").notNull().default(0),
    // 마지막 묶음을 커밋한 시각이다. 멈춘 반영을 검증 시각이 아니라 마지막 진행으로 판정하려고 둔다 — 2만 건 창은
    // 정상으로도 검증 뒤 한 시간 가까이 반영 중이다.
    projectionProgressedAt: timestamp("projection_progressed_at", { withTimezone: true }),
  },
  (table) => [
    unique("publication_run_id_key").on(table.runId),
    check(
      "publication_status_allowed",
      sql`${table.status} in ('pending', 'validated', 'projecting', 'published', 'failed')`,
    ),
    check("publication_expected_count_nonnegative", sql`${table.expectedCount} >= 0`),
    check("publication_normalized_count_nonnegative", sql`${table.normalizedCount} >= 0`),
    check("publication_published_count_nonnegative", sql`${table.publishedCount} >= 0`),
    check("publication_excluded_count_nonnegative", sql`${table.excludedCount} >= 0`),
    check(
      "publication_projected_member_count_bounded",
      sql`${table.projectedMemberCount} >= 0 and ${table.projectedMemberCount} <= ${table.normalizedCount}`,
    ),
    check(
      "publication_activation_chronology",
      sql`${table.activatedAt} is null or ${table.validatedAt} is null or ${table.activatedAt} >= ${table.validatedAt}`,
    ),
    check(
      "publication_validated_requires_validation_timestamp",
      sql`${table.status} not in ('validated', 'projecting', 'published') or ${table.validatedAt} is not null`,
    ),
    check(
      "publication_canonical_fingerprint_sha256",
      sql`${table.canonicalFingerprint} is null or ${table.canonicalFingerprint} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "publication_projector_version_nonempty",
      sql`${table.projectorVersion} is null or char_length(${table.projectorVersion}) > 0`,
    ),
    check(
      "publication_nonpublished_metadata_empty",
      sql`${table.status} = 'published' or (
        ${table.activatedAt} is null
        and ${table.publishedCount} = 0
        and ${table.canonicalFingerprint} is null
        and ${table.projectorVersion} is null
      )`,
    ),
    check(
      "publication_published_requires_gate",
      sql`${table.status} <> 'published' or (
        ${table.validatedAt} is not null
        and ${table.activatedAt} is not null
        and ${table.expectedCount} = ${table.publishedCount} + ${table.excludedCount}
        and ${table.normalizedCount} >= ${table.publishedCount}
        and ${table.normalizedCount} <= ${table.expectedCount}
        and ${table.canonicalFingerprint} is not null
        and ${table.projectorVersion} is not null
      )`,
    ),
  ],
);

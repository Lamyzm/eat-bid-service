import { describe, expect, test } from "bun:test";
import { expectedMigration, expectedMigrationInstant } from "@eatbid/db";

// 기대 migration은 커밋된 journal이 소유한다. fixture에 이름과 시각을 박으면 migration을 더할 때마다
// readiness 계약이 아니라 이 테스트가 먼저 깨진다.
const migrationCreatedAt = String(expectedMigrationInstant.epochMilliseconds);

describe("database readiness 검사", () => {
  test("변경 없이 정확한 migration과 API 필수·금지 권한을 확인한다", async () => {
    const database = await import("./database-readiness").catch(() => undefined);
    expect(database, "database readiness must exist").toBeDefined();
    const queries: string[] = [];
    const readiness = database!.createDatabaseReadiness({
      execute: async (query: { queryChunks?: unknown[] }) => {
        queries.push(String(query));
        return [{
          migration_name: expectedMigration,
          migration_created_at: migrationCreatedAt,
          is_superuser: false,
          is_login: true,
          inherits_privileges: false,
          can_create_role: false,
          can_create_database: false,
          can_replicate: false,
          bypasses_rls: false,
          has_role_membership: false,
          can_set_role: false,
          owns_database: false,
          can_connect_database: true,
          can_create_in_database: false,
          can_temp_in_database: false,
          can_use_core: true,
          can_use_mart: true,
          can_use_app: true,
          can_use_ingest: false,
          can_use_drizzle: true,
          can_create_core: false,
          can_create_mart: false,
          can_create_app: false,
          can_create_ingest: false,
          can_create_monitoring: false,
          can_create_drizzle: false,
          can_create_public: false,
          owns_relevant_objects: false,
          can_read_core: true,
          has_forbidden_core_table_privilege: false,
          can_read_mart: true,
          has_forbidden_mart_table_privilege: false,
          has_required_app_table_privileges: true,
          has_forbidden_app_table_privilege: false,
          has_sequence_privilege: false,
          has_forbidden_observation_table_privilege: false,
          can_read_migrations: true,
          has_forbidden_drizzle_table_privilege: false,
          has_public_table_privilege: false,
        }];
      },
    });
    await expect(readiness.isReady()).resolves.toBe(true);
    expect(queries).toHaveLength(1);
    expect(queries[0]!.toLowerCase()).not.toMatch(/\b(insert|update|delete|alter|create|drop|grant|revoke)\b/);
  });

  test("migration 불일치·과도한 권한·연결 실패에서 fail-closed한다", async () => {
    const database = await import("./database-readiness").catch(() => undefined);
    expect(database, "database readiness must exist").toBeDefined();
    const baseline = {
      migration_name: expectedMigration,
      migration_created_at: migrationCreatedAt,
      is_superuser: false, is_login: true, inherits_privileges: false,
      can_create_role: false, can_create_database: false, can_replicate: false, bypasses_rls: false,
      has_role_membership: false, can_set_role: false, owns_database: false,
      can_connect_database: true, can_create_in_database: false, can_temp_in_database: false,
      can_use_core: true, can_use_mart: true, can_use_app: true, can_use_ingest: false,
      can_use_drizzle: true, can_create_core: false, can_create_mart: false, can_create_app: false,
      can_create_ingest: false, can_create_monitoring: false, can_create_drizzle: false, can_create_public: false,
      owns_relevant_objects: false, can_read_core: true, has_forbidden_core_table_privilege: false,
      can_read_mart: true, has_forbidden_mart_table_privilege: false,
      has_required_app_table_privileges: true, has_forbidden_app_table_privilege: false,
      has_sequence_privilege: false, has_forbidden_observation_table_privilege: false, can_read_migrations: true,
      has_forbidden_drizzle_table_privilege: false, has_public_table_privilege: false,
    };
    for (const row of [
      { ...baseline, migration_name: "20260829002500_core_projection_lineage" },
      { ...baseline, migration_created_at: "1788056179000.0" },
      { ...baseline, migration_created_at: 1_788_056_179_000 },
      { ...baseline, can_create_app: true },
      { ...baseline, can_create_monitoring: true },
      { ...baseline, has_forbidden_observation_table_privilege: true },
      { ...baseline, can_temp_in_database: true },
      { ...baseline, has_role_membership: true },
      { ...baseline, has_sequence_privilege: true },
      { ...baseline, has_forbidden_app_table_privilege: true },
      { ...baseline, owns_relevant_objects: true },
    ]) {
      const readiness = database!.createDatabaseReadiness({ execute: async () => [row] });
      await expect(readiness.isReady()).resolves.toBe(false);
    }
    await expect(database!.createDatabaseReadiness({
      execute: async () => { throw new Error("offline"); },
    }).isReady()).resolves.toBe(false);
  });

  test("수집 관제 GRANT가 있어도 없어도 준비로 본다(ADR 0092 결정 6)", async () => {
    const database = await import("./database-readiness");
    const ready = {
      migration_name: expectedMigration,
      migration_created_at: migrationCreatedAt,
      is_superuser: false, is_login: true, inherits_privileges: false,
      can_create_role: false, can_create_database: false, can_replicate: false, bypasses_rls: false,
      has_role_membership: false, can_set_role: false, owns_database: false,
      can_connect_database: true, can_create_in_database: false, can_temp_in_database: false,
      can_use_core: true, can_use_mart: true, can_use_app: true, can_use_ingest: false,
      can_use_drizzle: true, can_create_core: false, can_create_mart: false, can_create_app: false,
      can_create_ingest: false, can_create_monitoring: false, can_create_drizzle: false, can_create_public: false,
      owns_relevant_objects: false, can_read_core: true, has_forbidden_core_table_privilege: false,
      can_read_mart: true, has_forbidden_mart_table_privilege: false,
      has_required_app_table_privileges: true, has_forbidden_app_table_privilege: false,
      has_sequence_privilege: false, has_forbidden_observation_table_privilege: false, can_read_migrations: true,
      has_forbidden_drizzle_table_privilege: false, has_public_table_privilege: false,
    };
    for (const row of [ready, { ...ready, can_use_ingest: true }]) {
      await expect(database.createDatabaseReadiness({ execute: async () => [row] }).isReady()).resolves.toBe(true);
    }
  });
});

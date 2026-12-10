import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";
import { monitoringStatementWatch } from "./statement-watch";
import { checkNames, columnNames, columnNullability, migrationSql } from "../mart/table-config.fixture";

const statementWatchMigration = "20261210121211_monitoring_statement_watch";

describe("monitoring.statement_watch 스키마", () => {
  test("느린 질의 기준값은 역할 oid와 queryid로 질의당 한 행이다", () => {
    const config = getTableConfig(monitoringStatementWatch);

    expect(config.schema).toBe("monitoring");
    expect(config.name).toBe("statement_watch");
    expect(config.primaryKeys.map((key) => key.columns.map((column) => column.name))).toEqual([
      ["role_oid", "query_id"],
    ]);
    expect(columnNames(monitoringStatementWatch)).toEqual([
      "role_oid",
      "query_id",
      "calls",
      "total_exec_ms",
      "slow",
      "observed_at",
      "called_at",
    ]);
    expect(Object.values(columnNullability(monitoringStatementWatch)).every((notNull) => notNull === true)).toBe(true);
    expect(checkNames(monitoringStatementWatch)).toContain("monitoring_statement_watch_counts_nonnegative");
  });

  test("migration이 표와 함께 통계 확장을 이미 있으면 건너뛰는 꼴로 선언한다", () => {
    const sql = migrationSql(statementWatchMigration);

    expect(sql).toContain("CREATE EXTENSION IF NOT EXISTS pg_stat_statements WITH SCHEMA public");
    expect(sql).toContain('CREATE TABLE "monitoring"."statement_watch"');
  });
});

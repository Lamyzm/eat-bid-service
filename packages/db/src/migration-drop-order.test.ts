import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const migrationsRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../drizzle");

const ALTER_TABLE = /ALTER\s+TABLE\s+(?:ONLY\s+)?("(?:[^"]+)"(?:\."[^"]+")?)\s+([\s\S]+)/i;
const DROP_COLUMN = /\bDROP\s+COLUMN\b/i;
const BARE_DROP_CONSTRAINT = /\bDROP\s+CONSTRAINT\s+(?!IF\s+EXISTS\b)("[^"]+"|\S+)/gi;

/**
 * PostgreSQL의 `DROP COLUMN`은 그 열에 걸린 FK·unique·check 제약을 함께 지운다. drizzle-kit은 snapshot이 기억하는 제약
 * 이름으로 `DROP CONSTRAINT`를 따로 만들어 넣는데, 그 줄이 같은 표의 `DROP COLUMN` 뒤에 오면 이미 사라진 제약을 지우려다
 * "does not exist"로 마이그레이션 전체가 되감긴다(2026-09-17 EAT-256). 같은 표에서 열을 지운 뒤 오는 `IF EXISTS` 없는
 * `DROP CONSTRAINT`를 찾는다. snapshot 이름과 실제 DB 이름이 어긋나는 경우는 SQL만으로 알 수 없어 통합 시험의 새 DB 적용이 잡는다.
 */
function dropConstraintsAfterDropColumn(sql: string): string[] {
  const droppedColumnTables = new Set<string>();
  const findings: string[] = [];
  for (const statement of sql.split("--> statement-breakpoint")) {
    const withoutComments = statement.replace(/--[^\n]*/g, "").trim();
    const match = ALTER_TABLE.exec(withoutComments);
    if (!match) continue;
    const [, table, actions] = match;
    if (droppedColumnTables.has(table)) {
      for (const constraint of actions.matchAll(BARE_DROP_CONSTRAINT)) findings.push(`${table} DROP CONSTRAINT ${constraint[1]}`);
    }
    if (DROP_COLUMN.test(actions)) droppedColumnTables.add(table);
  }
  return findings;
}

describe("열 삭제 뒤 제약 삭제 순서 판정", () => {
  test("같은 표에서 열을 지운 뒤 IF EXISTS 없이 제약을 지우면 잡는다", () => {
    const sql = [
      'ALTER TABLE "mart"."m" DROP COLUMN "item_code_value_id";',
      'ALTER TABLE "mart"."m" DROP CONSTRAINT "m_cohort_key";',
    ].join("--> statement-breakpoint\n");
    expect(dropConstraintsAfterDropColumn(sql)).toEqual(['"mart"."m" DROP CONSTRAINT "m_cohort_key"']);
  });

  test("열을 지우기 전의 제약 삭제, IF EXISTS, 다른 표의 제약 삭제는 통과시킨다", () => {
    const sql = [
      'ALTER TABLE "mart"."m" DROP CONSTRAINT "m_fk";',
      'ALTER TABLE "mart"."m" DROP COLUMN "item_code_value_id";',
      'ALTER TABLE "mart"."m" DROP CONSTRAINT IF EXISTS "m_cohort_key";',
      'ALTER TABLE "mart"."other" DROP CONSTRAINT "other_key";',
      '-- ALTER TABLE "mart"."m" DROP CONSTRAINT "comment_only";',
    ].join("--> statement-breakpoint\n");
    expect(dropConstraintsAfterDropColumn(sql)).toEqual([]);
  });
});

describe("커밋된 마이그레이션", () => {
  test("어느 마이그레이션도 열을 지운 표의 제약을 그 뒤에 다시 지우지 않는다", () => {
    const migrations = readdirSync(migrationsRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory());
    expect(migrations.length).toBeGreaterThan(0);
    const findings = migrations.flatMap((entry) =>
      dropConstraintsAfterDropColumn(readFileSync(join(migrationsRoot, entry.name, "migration.sql"), "utf8")).map(
        (finding) => `${entry.name}: ${finding} — DROP COLUMN이 이미 지운 제약입니다. 이 줄을 지우십시오.`,
      ),
    );
    expect(findings).toEqual([]);
  });
});

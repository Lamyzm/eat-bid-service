import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { inspectServerDatabaseFailures } from "./check-server-database-failures.mjs";

const repositoryRoot = fileURLToPath(new URL("../../", import.meta.url));

function inspect(files) {
  const root = mkdtempSync(path.join(tmpdir(), "eatbid-server-db-failures-"));
  try {
    for (const [relativePath, contents] of Object.entries(files)) {
      const target = path.join(root, "apps", "server", "src", relativePath);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, contents, "utf8");
    }
    return inspectServerDatabaseFailures({ repoRoot: root });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("분류기 밖에서 unique 위반 코드를 직접 비교하면 거부한다", () => {
  const report = inspect({
    "modules/account/infrastructure/sql.ts": 'export const race = (e: { code?: string }) => e.code === "23505";\n',
  });
  assert.deepEqual(report.findings.map((item) => [item.rule, item.line]), [["sqlstate-outside-classifier", 1]]);
});

test("템플릿 리터럴과 상수 선언으로 숨겨도 거부한다", () => {
  const report = inspect({
    "platform/http/filter.ts": "const TIMEOUT = `57014`;\nconst CODES = new Set(['40001', '08006']);\nexport { TIMEOUT, CODES };\n",
  });
  assert.deepEqual(report.findings.map((item) => item.line), [1, 2, 2]);
});

test("분류기 파일과 시험 파일, 목록에 없는 다섯 자리 문자열은 통과한다", () => {
  const report = inspect({
    "platform/database/postgres-failure.ts": 'export const UNIQUE = "23505";\n',
    "platform/database/postgres-failure.test.ts": 'export const UNIQUE = "23505";\n',
    "modules/reference/zip.ts": 'export const zip = "50901";\n',
  });
  assert.equal(report.inspectedCount, 2);
  assert.deepEqual(report.findings, []);
});

test("postgres.js begin·reserve와 날 SQL begin·savepoint로 트랜잭션을 손으로 열면 거부한다", () => {
  const report = inspect({
    "modules/a.ts": "export const a = (sql: any) => sql.begin(async (tx: any) => tx`select 1`);\n",
    "modules/b.ts": "export const b = async (sql: any) => { const c = await sql.reserve(); return c; };\n",
    "modules/c.ts": "export const c = (sql: any) => sql`BEGIN`;\nexport const d = (sql: any, n: string) => sql`savepoint ${n}`;\n",
  });
  assert.deepEqual(report.findings.map((item) => [item.path.split("/").pop(), item.rule, item.line]), [
    ["a.ts", "manual-transaction", 1],
    ["b.ts", "manual-transaction", 1],
    ["c.ts", "manual-transaction", 1],
    ["c.ts", "manual-transaction", 2],
  ]);
});

test("요소 접근과 unsafe 날 문자열로 트랜잭션을 열어도 거부한다", () => {
  const report = inspect({
    "modules/a.ts": 'export const a = (sql: any) => sql["begin"]("read write", async (tx: any) => tx`select 1`);\n',
    "modules/b.ts": 'export const b = (sql: any) => sql.unsafe("BEGIN ISOLATION LEVEL SERIALIZABLE");\n',
  });
  assert.deepEqual(report.findings.map((item) => [item.path.split("/").pop(), item.rule]), [
    ["a.ts", "manual-transaction"],
    ["b.ts", "manual-transaction"],
  ]);
});

test("인자를 받는 도메인 reserve·begin 메서드는 트랜잭션 꼴이 아니라 통과한다", () => {
  const report = inspect({
    "modules/a.ts": "export const a = (seats: any, id: number) => seats.reserve(id);\nexport const b = (timer: any) => timer.begin('now');\n",
  });
  assert.deepEqual(report.findings, []);
});

test("drizzle transaction 콜백과 begin으로 시작하지 않는 SQL은 통과한다", () => {
  const report = inspect({
    "modules/a.ts": "export const a = (db: any, sql: any) => db.transaction(async (tx: any) => tx.execute(sql`select begin_at from t`));\n",
  });
  assert.deepEqual(report.findings, []);
});

test("지금 저장소의 서버 코드는 분류기 밖에서 SQLSTATE를 쓰지 않는다", () => {
  assert.deepEqual(inspectServerDatabaseFailures({ repoRoot: repositoryRoot }).findings, []);
});

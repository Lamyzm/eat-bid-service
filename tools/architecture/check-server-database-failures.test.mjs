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

test("지금 저장소의 서버 코드는 분류기 밖에서 SQLSTATE를 쓰지 않는다", () => {
  assert.deepEqual(inspectServerDatabaseFailures({ repoRoot: repositoryRoot }).findings, []);
});

/** @module 책임: 서버 production 코드가 PostgreSQL 오류 코드(SQLSTATE)를 분류기 밖에서 직접 비교하지 않는지 검사해 DB 실패 판정을 한곳에 묶는다. */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const repoRoot = process.env.SERVER_DATABASE_FAILURES_ROOT
  ? path.resolve(process.env.SERVER_DATABASE_FAILURES_ROOT)
  : fileURLToPath(new URL("../../", import.meta.url));

/** SQLSTATE를 읽어도 되는 유일한 파일이다. 여기서 실패 종류로 바꾼 뒤 나머지는 그 종류만 본다. */
export const CLASSIFIER_PATH = "apps/server/src/platform/database/postgres-failure.ts";

/**
 * 서버가 실제로 갈래를 나눌 만한 SQLSTATE의 닫힌 목록이다. 모든 5자리 문자열을 잡으면 우편번호·날짜 조각까지
 * 걸리므로, PostgreSQL 부록 A에서 무결성·동시성·자원·연결·권한 계열만 골랐다. 새 코드를 분기하고 싶다면
 * 분류기에 종류를 더하고 여기에도 더한다.
 */
export const GUARDED_SQLSTATES = new Set([
  "23000", "23502", "23503", "23505", "23514", "23P01",
  "25P02",
  "40001", "40P01",
  "42501", "42P01",
  "53000", "53100", "53200", "53300",
  "55P03",
  "57014", "57P01", "57P02", "57P03",
  "08000", "08001", "08003", "08004", "08006", "08007", "08P01",
  "22001", "22P02",
]);

const SOURCE_FILE = /\.[cm]?ts$/u;
const TEST_FILE = /\.(?:test|spec)\.[cm]?ts$/u;
const compare = (left, right) => (left < right ? -1 : left > right ? 1 : 0);

function sourceFiles(directory) {
  let entries;
  try {
    entries = readdirSync(directory, { recursive: true });
  } catch {
    return [];
  }
  return entries
    .map((entry) => entry.toString().replaceAll("\\", "/"))
    .filter((entry) => SOURCE_FILE.test(entry) && !TEST_FILE.test(entry) && !entry.endsWith(".d.ts"))
    .filter((entry) => statSync(path.join(directory, entry)).isFile())
    .sort(compare);
}

function literalFindings(repositoryPath, source) {
  const sourceFile = ts.createSourceFile(repositoryPath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const findings = [];
  const visit = (node) => {
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && GUARDED_SQLSTATES.has(node.text)) {
      findings.push({
        path: repositoryPath,
        line: sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1,
        rule: "sqlstate-outside-classifier",
        reason: `SQLSTATE "${node.text}"를 분류기 밖에서 쓴다. ${CLASSIFIER_PATH}의 classifyPostgresFailure·isKnownUniqueViolation으로 판정해 감싼 오류(cause)와 드라이버 연결 실패를 같은 규칙으로 본다.`,
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return findings;
}

/** `sourceRoot` 아래 production TypeScript를 모두 본다. 시험은 실패를 흉내 내려고 코드를 써야 하므로 대상이 아니다. */
export function inspectServerDatabaseFailures({ repoRoot: root, sourceRoot = "apps/server/src" }) {
  const directory = path.join(path.resolve(root), sourceRoot);
  const files = sourceFiles(directory);
  const findings = [];
  for (const file of files) {
    const repositoryPath = `${sourceRoot}/${file}`;
    if (repositoryPath === CLASSIFIER_PATH) continue;
    findings.push(...literalFindings(repositoryPath, readFileSync(path.join(directory, file), "utf8")));
  }
  return { inspectedCount: files.length, findings };
}

function main() {
  const report = inspectServerDatabaseFailures({ repoRoot });
  if (report.findings.length) {
    console.error("서버 DB 실패 판정 검사가 실패했습니다:");
    for (const item of report.findings) console.error(`- ${item.path}:${item.line} [${item.rule}] ${item.reason}`);
    process.exitCode = 1;
    return;
  }
  console.log(`서버 DB 실패 판정 검사가 통과했습니다. 서버 파일 ${report.inspectedCount}개`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();

/**
 * @module 책임: 서버 production 코드의 DB 실패 판정과 트랜잭션 수명이 정해진 한 길로만 흐르는지 검사한다 — SQLSTATE는
 * 분류기에서만 읽고, 트랜잭션은 drizzle `transaction()`으로만 연다.
 */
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
  "25P02", "25P03",
  "40001", "40P01",
  "42501", "42P01",
  "53000", "53100", "53200", "53300",
  "55P03",
  "57014", "57P01", "57P02", "57P03",
  "08000", "08001", "08003", "08004", "08006", "08007", "08P01",
  "22001", "22P02",
]);

/**
 * 손으로 트랜잭션을 여닫는 길이다. postgres.js `begin`·`reserve`나 날 SQL `begin`은 닫는 책임을 호출자에게 넘겨, 예외 한 번에
 * 연결이 트랜잭션을 연 채 풀로 돌아간다. 그 연결을 받은 다음 요청의 쓰기는 savepoint로 들어가 성공한 채 사라진다
 * (2026-09-17 조용한 롤백). drizzle `transaction()`은 콜백이 끝나면 커밋·롤백을 스스로 하므로 그것만 쓴다.
 */
const MANUAL_TRANSACTION_METHODS = new Set(["begin", "reserve"]);
const MANUAL_TRANSACTION_SQL = /^\s*(?:begin|start\s+transaction|commit|rollback|savepoint|release\s+savepoint)\b/iu;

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

/**
 * postgres.js의 손 트랜잭션 호출 꼴만 고른다. `begin`은 마지막 인자가 콜백이고 `reserve`는 인자가 없다. 이름만 보면 시장 자리
 * `reserve(seat)` 같은 도메인 메서드까지 막혀 다른 작업의 커밋이 서므로 꼴로 좁힌다. `x["begin"](...)`도 같은 꼴로 본다.
 */
function manualTransactionMethod(node) {
  if (!ts.isCallExpression(node)) return null;
  const callee = node.expression;
  let name = null;
  if (ts.isPropertyAccessExpression(callee)) name = callee.name.text;
  else if (ts.isElementAccessExpression(callee) && ts.isStringLiteralLike(callee.argumentExpression)) name = callee.argumentExpression.text;
  if (!MANUAL_TRANSACTION_METHODS.has(name)) return null;
  const last = node.arguments.at(-1);
  if (name === "begin") return last !== undefined && (ts.isArrowFunction(last) || ts.isFunctionExpression(last)) ? name : null;
  return node.arguments.length === 0 ? name : null;
}

function manualTransaction(sourceFile, repositoryPath, node, what) {
  return {
    path: repositoryPath,
    line: sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1,
    rule: "manual-transaction",
    reason: `${what}로 트랜잭션을 손으로 연다. 예외 한 번에 연결이 트랜잭션을 연 채 풀로 돌아가 다음 요청의 쓰기가 조용히 사라지므로 drizzle transaction() 콜백만 쓴다.`,
  };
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
    const method = manualTransactionMethod(node);
    if (method !== null) findings.push(manualTransaction(sourceFile, repositoryPath, node, `.${method}()`));
    // `client.unsafe("begin")`처럼 날 문자열로 넘기는 길도 같은 사고를 낸다.
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "unsafe") {
      const first = node.arguments[0];
      if (first !== undefined && (ts.isStringLiteral(first) || ts.isNoSubstitutionTemplateLiteral(first))
        && MANUAL_TRANSACTION_SQL.test(first.text)) {
        findings.push(manualTransaction(sourceFile, repositoryPath, node, first.text.trim().split(/\s+/u)[0]));
      }
    }
    if (ts.isTaggedTemplateExpression(node)) {
      const head = ts.isNoSubstitutionTemplateLiteral(node.template) ? node.template.text : node.template.head.text;
      if (MANUAL_TRANSACTION_SQL.test(head)) findings.push(manualTransaction(sourceFile, repositoryPath, node, head.trim().split(/\s+/u)[0]));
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
    console.error("서버 DB 실패 판정·트랜잭션 검사가 실패했습니다:");
    for (const item of report.findings) console.error(`- ${item.path}:${item.line} [${item.rule}] ${item.reason}`);
    process.exitCode = 1;
    return;
  }
  console.log(`서버 DB 실패 판정·트랜잭션 검사가 통과했습니다. 서버 파일 ${report.inspectedCount}개`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();

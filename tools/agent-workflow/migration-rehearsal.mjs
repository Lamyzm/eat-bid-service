/**
 * @module 책임: 운영 마이그레이션 시험 기록의 꼴(`packages/db/migration-rehearsals/<폴더>.json`)을 소유한다 — 운영에서 돌릴 psql
 * 스크립트를 만들고, 그 출력에서 기록을 쓰고, 저장소에 든 기록의 칸과 SQL 해시를 확인한다(ADR 0130).
 *
 * 왜 저장소 파일인가: 병합 뒤 판정이 GitHub API로 "그 파일을 더한 PR의 본문"을 찾던 길은 병합 커밋에서 이름을 바꾼 마이그레이션을
 * 찾지 못했다(2026-12-20 #1162 → v0.1.340 보류). 기록이 tree에 있으면 PR 검사와 병합 뒤 판정이 같은 커밋의 같은 파일을 읽고,
 * 보류된 뒤에는 기록을 더하는 PR 하나로 풀린다. 이 모듈은 운영 DB에 접속하지 않는다 — psql은 사람이나 에이전트가 직접 쳐서
 * 운영 명령 hook이 그 명령을 보게 한다.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * `migration-range.mjs`의 `MIGRATION_PATH`와 같은 폴더다. 그 모듈은 파서(libpg-query)를 끌어오므로 정적으로 import하지 않는다 —
 * `cli.mjs`가 이 모듈을 정적으로 읽어도 의존성 설치 없이 도는 `workflow:argo-smoke`가 깨지지 않게 한다(#858).
 */
const MIGRATION_PATH = "packages/db/drizzle";
export const REHEARSAL_DIR = "packages/db/migration-rehearsals";
/**
 * 운영 시험이 필요한 이유의 종류(`migration-safety.mjs`가 붙인다). `lock`은 추가만 하면서 잠금을 쥔 채 표를 훑거나 다시 쓰거나
 * 색인을 만드는 문장이다 — 작은 표에서는 자동으로 내는 문장이라 큰 표에서 더해지는 위험은 "잠금을 몇 초 쥐는가"이고, 되감기
 * 시험이 그 시간을 재고 기록이 그 이유를 푼다. `human`은 지우기·이름이나 타입 바꾸기·행 고치기·권한·판정 불가처럼 옛 server와의
 * 호환이나 되돌릴 수 없음이 위험인 문장이라 시험이 재지 못하므로 기록이 있어도 사람이 낸다(ADR 0130 결정 2). 판정기를 부르지 않는
 * 모듈도 이 어휘를 쓰도록 파서 없는 이 모듈이 소유한다.
 */
export const FINDING_KIND = Object.freeze({ lock: "lock", human: "human" });
export const REHEARSAL_FORMAT = "eatbid.migration-rehearsal.v1";
/**
 * 시험은 운영 migration Job과 같은 역할로 돈다. 소유자·권한 오류는 이 역할에서만 보인다 — 레거시 public 표는 소유자가 `eatbid`라
 * migrator가 지울 수 없었는데 CI의 일회용 DB에는 그 표가 없었다(runtime-and-deployment "사람이 내는 마이그레이션 릴리스").
 */
export const MIGRATOR_ROLE = "eatbid_migrator";
/** 운영 migration Job의 시도당 `lock_timeout`(`packages/db/src/lock-retry.ts`의 `attemptLockTimeout`)과 같게 시험한다. */
const LOCK_TIMEOUT = "2s";
/**
 * 시험 문장 하나의 상한. 표를 다시 쓰는 문장은 시험하는 동안에도 운영 표를 막으므로, 모르고 몇 분씩 막지 않게 묶는다. 잠금 문턱
 * (2초)을 넘는 문장은 어차피 자동으로 나가지 않으므로 기본 10초면 잠금·훑기 문장의 시간을 재기에 넉넉하다. 사람이 낼 긴 문장을 재야
 * 하면 `--statement-timeout`으로 늘리고, 운영 명령 hook이 묻는 psql 명령을 사용자가 적은 시각에 친다.
 */
export const DEFAULT_STATEMENT_TIMEOUT = "10s";
const TIMEOUT_PATTERN = /^\d+(ms|s|min)$/u;
/** 시각이 미래면 미리 써 둔 기록이다. CI 시계와 운영 DB 시계의 차이만 봐준다. */
const CLOCK_SKEW_MS = 10 * 60 * 1000;
const MARK = "eatbid-rehearsal";
const SHA256 = /^[0-9a-f]{64}$/u;
const AT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/u;

export const rehearsalPath = (folder) => `${REHEARSAL_DIR}/${folder}.json`;
const migrationSqlPath = (folder) => `${MIGRATION_PATH}/${folder}/migration.sql`;
const lf = (text) => String(text).replace(/\r\n?/gu, "\n");

/**
 * SQL 해시. 줄 끝을 LF로 맞추고 앞뒤 공백을 뺀 SQL의 sha256이다 — Windows 작업 폴더(autocrlf), CI checkout, stdout을 trim하는
 * git 호출이 같은 SQL에 같은 해시를 내게 한다. 문장 안의 글자는 한 자라도 바뀌면 해시가 달라진다.
 */
export function sqlDigest(sql) {
  return createHash("sha256").update(lf(sql).trim(), "utf8").digest("hex");
}

/** 끝의 빈 줄·주석 줄을 빼고 마지막 줄이 `;`로 끝나는가. 아니면 psql이 다음 줄(`\echo`·`rollback;`)을 같은 문장으로 읽는다. */
function endsWithSemicolon(sql) {
  const lines = lf(sql).split("\n");
  while (lines.length > 0 && /^\s*(--.*)?$/u.test(lines.at(-1))) lines.pop();
  return (lines.at(-1) ?? "").trimEnd().endsWith(";");
}

/**
 * 운영에서 돌릴 psql 스크립트. `migrations`는 적용 순서대로 `{ folder, sql }`이다. migration Job처럼 한 트랜잭션에서 차례로 돌리고
 * `rollback`으로 끝난다. 마이그레이션마다 표식 줄을 남겨 출력에서 그 마이그레이션의 문장 시간만 더할 수 있게 한다.
 */
export function rehearsalScript(migrations, { statementTimeout = DEFAULT_STATEMENT_TIMEOUT } = {}) {
  if (migrations.length === 0) throw new Error("시험할 마이그레이션이 없습니다.");
  if (!TIMEOUT_PATTERN.test(statementTimeout)) throw new Error(`statement_timeout은 단위를 붙인 수(예: 10s, 500ms, 5min)여야 합니다: ${statementTimeout}`);
  const lines = [
    "-- 운영 마이그레이션 시험(ADR 0130). rollback으로 끝나 운영 DB에 남는 것이 없다.",
    "-- 출력 전체(2>&1)를 파일로 받아 `pnpm workflow:migration-rehearsal -- record <출력 파일>`에 넘긴다. psql -q는 ROLLBACK 줄을 지우므로 쓰지 않는다.",
    "\\set ON_ERROR_STOP on",
    "\\timing on",
    "begin;",
    `set local lock_timeout = '${LOCK_TIMEOUT}';`,
    `set local statement_timeout = '${statementTimeout}';`,
    `set local role ${MIGRATOR_ROLE};`,
    "select current_user as rehearsal_role, now() as rehearsal_at;",
  ];
  for (const { folder, sql } of migrations) {
    if (!endsWithSemicolon(sql)) throw new Error(`${folder}: 마지막 문장이 ;로 끝나지 않습니다.`);
    lines.push(`\\echo ${MARK} begin ${folder} ${sqlDigest(sql)}`, lf(sql).trimEnd(), `\\echo ${MARK} end ${folder}`);
  }
  lines.push("rollback;", `\\echo ${MARK} done`);
  return `${lines.join("\n")}\n`;
}

/**
 * 시험할 SQL에 트랜잭션을 끝내거나 여는 문장(`COMMIT`·`BEGIN`·`SAVEPOINT` 등)이 있으면 거부한다. 그런 문장이 있으면 운영 시험이
 * 중간에 커밋돼 rollback이 되돌리지 못한다. 문자열·`$$` 본문을 속지 않게 운영과 같은 PostgreSQL 16 파서로 읽는다 — 파서는 여기서만
 * 불러 이 모듈을 정적으로 읽는 `cli.mjs`가 의존성 없이 돌게 한다. 읽지 못한 SQL도 거부한다.
 */
export async function assertRehearsable(migrations) {
  const { loadModule, parseSync } = await import("libpg-query");
  await loadModule();
  for (const { folder, sql } of migrations) {
    let statements;
    try {
      statements = (parseSync(lf(sql)).stmts ?? []).map((entry) => Object.keys(entry.stmt)[0]);
    } catch {
      throw new Error(`${folder}: PostgreSQL 16 문법으로 읽지 못해 시험 스크립트를 만들지 않습니다.`);
    }
    if (statements.includes("TransactionStmt")) {
      throw new Error(`${folder}: 트랜잭션 제어 문장(COMMIT·BEGIN·SAVEPOINT 등)이 있어 시험이 운영에 커밋될 수 있습니다. 마이그레이션에서 빼세요.`);
    }
  }
}

/** psql 기본 출력의 timestamptz(`2026-12-19 12:35:29.527873+00`)를 ISO 8601로 바꾼다. */
function isoFromPsql(date, time, hours, minutes) {
  return `${date}T${time}${hours}:${minutes ?? "00"}`;
}

/**
 * psql 출력에서 마이그레이션마다 문장 실행 시간을 읽는다. 순수 함수다. 시험 역할과 시각은 첫 select 줄에서, 문장 시간은 표식 줄
 * 사이의 `Time: … ms`를 더해서, 끝은 ROLLBACK 줄과 마침 표식으로 확인한다. `problems`가 비어야 기록으로 쓴다.
 */
export function parseRehearsalOutput(text) {
  const lines = lf(text).split("\n");
  const problems = [];
  const firstMark = lines.findIndex((line) => line.startsWith(`${MARK} `));
  const header = lines
    .slice(0, firstMark === -1 ? lines.length : firstMark)
    .map((line) => line.match(/^\s*(\S+)\s*\|\s*(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}(?:\.\d+)?)([+-]\d{2})(?::?(\d{2}))?\s*$/u))
    .find(Boolean);
  const role = header?.[1] ?? null;
  const rehearsedAt = header ? isoFromPsql(header[2], header[3], header[4], header[5]) : null;
  if (role !== MIGRATOR_ROLE) problems.push(`시험 역할이 ${MIGRATOR_ROLE}이 아닙니다(${role ?? "읽지 못함"}). 생성한 스크립트를 그대로 돌리세요.`);

  for (const line of lines.filter((candidate) => /\bERROR:/u.test(candidate))) problems.push(`psql이 오류를 냈습니다: ${line.trim()}`);
  // 시험 도중 트랜잭션이 끝났다는 뜻이다(마이그레이션 안의 COMMIT 등). 그 뒤 문장은 한 트랜잭션 밖에서 돌았다.
  if (lines.some((line) => /no transaction in progress/u.test(line))) problems.push("시험 도중 트랜잭션이 끝났습니다(no transaction in progress). 한 트랜잭션 안에서 rollback까지 가야 합니다.");
  if (!lines.slice(0, firstMark === -1 ? lines.length : firstMark).some((line) => line.trim() === "BEGIN")) problems.push("시험이 BEGIN으로 시작하지 않았습니다.");

  const migrations = [];
  let open = null;
  let last = -1;
  lines.forEach((line, index) => {
    const begin = line.match(new RegExp(`^${MARK} begin (\\S+) ([0-9a-f]{64})$`, "u"));
    const end = line.match(new RegExp(`^${MARK} end (\\S+)$`, "u"));
    const time = line.match(/^Time: (\d+(?:\.\d+)?) ms/u);
    if (begin && migrations.some(({ folder }) => folder === begin[1])) problems.push(`${begin[1]}의 표식이 두 번 나옵니다. 한 번 돌린 출력만 넘기세요.`);
    if (begin) open = { folder: begin[1], sqlSha256: begin[2], statementsMs: 0, timed: 0 };
    else if (end && open?.folder === end[1]) {
      // 시간 줄이 없으면 0ms로 문턱을 넘기게 된다(\timing이 꺼졌거나 psql 메시지가 현지화된 경우). 모르는 시간을 0으로 두지 않는다.
      if (open.timed === 0) problems.push(`${open.folder}의 문장 시간 줄(\`Time: … ms\`)을 찾지 못했습니다. \\timing을 켠 영어 psql 출력이어야 합니다.`);
      migrations.push({ folder: open.folder, sqlSha256: open.sqlSha256, statementsMs: Math.round(open.statementsMs * 1000) / 1000 });
      open = null;
      last = index;
    } else if (time && open) {
      open.statementsMs += Number(time[1]);
      open.timed += 1;
    }
  });
  if (firstMark === -1) problems.push("마이그레이션 표식 줄을 찾지 못했습니다. 생성한 스크립트를 그대로 돌리고 출력 전체를 받으세요.");
  if (open) problems.push(`${open.folder}의 끝 표식이 없습니다. 그 마이그레이션 도중에 멈췄습니다.`);
  const tail = last === -1 ? [] : lines.slice(last + 1).map((line) => line.trim());
  if (!tail.includes("ROLLBACK") || !tail.includes(`${MARK} done`)) problems.push("마지막 ROLLBACK을 확인하지 못했습니다. 시험은 rollback으로 끝나야 합니다.");
  return { problems, role, rehearsedAt, migrations };
}

/** 기록 파일 내용. 칸 순서를 고정해 같은 시험이 같은 파일을 내게 한다. */
export function composeRecord({ sqlSha256, rehearsedAt, statementsMs, note }) {
  const record = { format: REHEARSAL_FORMAT, sqlSha256, rehearsedAt, role: MIGRATOR_ROLE, statementsMs, result: "rollback" };
  return `${JSON.stringify(note ? { ...record, note } : record, null, 2)}\n`;
}

/**
 * 저장소에 든 기록 하나를 읽어 확인한다. 순수 함수다. `text`가 null이면 기록이 없다. `sql`은 그 커밋의 마이그레이션 SQL이다 —
 * 해시가 다르면 시험한 뒤 SQL이 바뀐 것이라 기록으로 쓰지 않는다. `now`(epoch ms)보다 뒤의 시각은 받지 않는다.
 */
export function readRehearsalRecord({ folder, text, sql, now }) {
  const path = rehearsalPath(folder);
  if (text === null || text === undefined) return { record: null, problems: [`운영 시험 기록이 없습니다: ${path}`] };
  let record;
  try {
    record = JSON.parse(text);
  } catch {
    return { record: null, problems: [`${path}을 JSON으로 읽지 못했습니다.`] };
  }
  const problems = [];
  if (record?.format !== REHEARSAL_FORMAT) problems.push(`${path}: format이 ${REHEARSAL_FORMAT}이 아닙니다.`);
  if (!SHA256.test(String(record?.sqlSha256 ?? ""))) problems.push(`${path}: sqlSha256이 sha256 hex가 아닙니다.`);
  else if (sql === undefined || record.sqlSha256 !== sqlDigest(sql)) {
    problems.push(`${path}: 시험한 SQL과 지금 ${migrationSqlPath(folder)}의 해시가 다릅니다. 바뀐 SQL로 다시 시험하세요.`);
  }
  const at = String(record?.rehearsedAt ?? "");
  if (!AT_PATTERN.test(at) || Number.isNaN(Date.parse(at))) problems.push(`${path}: rehearsedAt이 시간대를 붙인 ISO 8601 시각이 아닙니다.`);
  else if (Date.parse(at) > now + CLOCK_SKEW_MS) problems.push(`${path}: rehearsedAt ${at}이 지금보다 뒤입니다.`);
  if (record?.role !== MIGRATOR_ROLE) problems.push(`${path}: role이 ${MIGRATOR_ROLE}이 아닙니다. 운영 migration Job과 같은 역할로 시험해야 권한·소유자 오류가 보입니다.`);
  if (!Number.isFinite(record?.statementsMs) || record.statementsMs < 0) problems.push(`${path}: statementsMs가 0 이상의 수가 아닙니다.`);
  if (record?.result !== "rollback") problems.push(`${path}: result가 rollback이 아닙니다. 운영 시험은 rollback으로만 끝냅니다.`);
  return { record: problems.length === 0 ? record : null, problems };
}

/** 커밋에 든 기록 파일 내용. 없으면 null이다. `git`은 인자 배열을 받아 stdout을 돌려주고 실패하면 던지는 함수다. */
export function committedRecord(git, commit, folder) {
  try {
    return git(["show", `${commit}:${rehearsalPath(folder)}`]);
  } catch {
    return null;
  }
}

function gitIn(cwd, args) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", shell: false, windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`git ${args.slice(0, 3).join(" ")} 실패: ${(result.error?.message ?? result.stderr ?? "").trim()}`);
  return result.stdout;
}

/** 폴더를 주지 않으면 이 가지가 origin/main 이후 새로 더한 마이그레이션을 적용 순서대로 고른다(`workflow:pr`과 같은 범위). */
function branchMigrationFolders(root) {
  const base = gitIn(root, ["merge-base", "origin/main", "HEAD"]).trim();
  return gitIn(root, ["-c", "core.quotePath=false", "diff", "--name-only", "--diff-filter=A", base, "HEAD", "--", MIGRATION_PATH])
    .split("\n")
    .filter((path) => path.endsWith("/migration.sql"))
    .map((path) => path.split("/").at(-2))
    .sort();
}

/**
 * `pnpm workflow:migration-rehearsal -- script [--statement-timeout 10s] [폴더…]`는 운영 시험 스크립트를 stdout에 쓰고,
 * `pnpm workflow:migration-rehearsal -- record <출력 파일> [--note <글>]`은 그 출력에서 기록 파일을 쓴다.
 * 두 단계 사이의 psql은 부르는 사람이 운영에 직접 친다(docs/operations/main-authority-cutover.md §8).
 */
export async function runMigrationRehearsal({ args = [], cwd = process.cwd(), stdout = process.stdout } = {}) {
  const [command, ...rest] = args[0] === "--" ? args.slice(1) : args;
  const root = gitIn(cwd, ["rev-parse", "--show-toplevel"]).trim();
  const sqlOf = (folder) => readFileSync(join(root, migrationSqlPath(folder)), "utf8");

  if (command === "script") {
    const timeoutIndex = rest.indexOf("--statement-timeout");
    const statementTimeout = timeoutIndex === -1 ? DEFAULT_STATEMENT_TIMEOUT : rest[timeoutIndex + 1];
    const named = rest.filter((arg, index) => !arg.startsWith("--") && (timeoutIndex === -1 || index !== timeoutIndex + 1));
    // 적은 순서가 아니라 적용 순서(폴더 이름 = 시각)로 돌린다. migration Job도 그 순서로 적용한다.
    const folders = (named.length > 0 ? named : branchMigrationFolders(root)).toSorted();
    const migrations = folders.map((folder) => ({ folder, sql: sqlOf(folder) }));
    await assertRehearsable(migrations);
    stdout.write(rehearsalScript(migrations, { statementTimeout }));
    return;
  }
  if (command === "record") {
    const noteIndex = rest.indexOf("--note");
    const note = noteIndex === -1 ? undefined : rest[noteIndex + 1];
    const file = rest.find((arg, index) => !arg.startsWith("--") && (noteIndex === -1 || index !== noteIndex + 1));
    if (!file) throw new Error("record 뒤에 psql 출력 파일을 적으세요.");
    const parsed = parseRehearsalOutput(readFileSync(file, "utf8"));
    const problems = [...parsed.problems];
    for (const { folder, sqlSha256 } of parsed.migrations) {
      if (sqlDigest(sqlOf(folder)) !== sqlSha256) problems.push(`${folder}: 시험한 뒤 ${migrationSqlPath(folder)}이 바뀌었습니다. 다시 시험하세요.`);
    }
    if (problems.length > 0) throw new Error(`기록을 쓰지 않았습니다:\n${problems.map((problem) => `- ${problem}`).join("\n")}`);
    mkdirSync(join(root, REHEARSAL_DIR), { recursive: true });
    for (const { folder, sqlSha256, statementsMs } of parsed.migrations) {
      writeFileSync(join(root, rehearsalPath(folder)), composeRecord({ sqlSha256, rehearsedAt: parsed.rehearsedAt, statementsMs, note }));
      stdout.write(`기록을 썼습니다: ${rehearsalPath(folder)} (문장 실행 ${statementsMs}ms)\n`);
    }
    return;
  }
  throw new Error("명령은 script 또는 record입니다: pnpm workflow:migration-rehearsal -- script [--statement-timeout 10s] [폴더…] | record <psql 출력 파일>");
}

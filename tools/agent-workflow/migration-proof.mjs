/**
 * @module 책임: 운영 시험이 필요한 마이그레이션마다 저장소의 운영 시험 기록(`migration-rehearsal.mjs`)을 읽어, PR 검사·`pnpm workflow:pr`은
 * 병합 전에 시험을 끝냈는지, 병합 뒤 릴리스 판정은 어떤 이유를 보류 사유에서 뺄지를 같은 규칙으로 판정한다(ADR 0119 결정 3, ADR 0130).
 *
 * 왜 병합 전인가: 판정기가 보류한 문장이 main에 들어오면 직전 태그 이후 누적 변경을 보는 자동 릴리스가 뒤 병합을 모두 묶는다
 * (2026-12-11 #634 → #827 미배포). 왜 잠금·훑기만 푸는가: 되감기 시험이 재는 것은 문장이 잠금을 쥐는 시간과 권한·소유자 오류다.
 * 옛 server 호환이나 되돌릴 수 없음은 재지 못하므로 지우기·이름 바꾸기 같은 문장은 기록이 있어도 사람이 낸다.
 * 이 게이트는 시험이 잘 됐는지 보지 않는다 — 기록의 칸과 SQL 해시, 잰 시간이 문턱 아래인지만 본다.
 */
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

import { committedRecord, FINDING_KIND, readRehearsalRecord, rehearsalPath } from "./migration-rehearsal.mjs";

/**
 * 한 릴리스가 큰 표 잠금을 쥐어도 되는 시간(문장 실행 시간 합, ms). migration Job의 시도당 `lock_timeout`(2초)과 같은 값이다 —
 * ADR 0091이 잠금을 기다리는 시간을 묶은 값으로 쥐는 시간도 묶어, 앱 질의가 마이그레이션 때문에 기다리는 시간을 최악 약 4초(대기 2초 +
 * 보유 2초)로 둔다. API 문장 시한(`apiStatementTimeout`, 16초) 안이라 실패하지 않고 늦어진다(ADR 0130 결정 2).
 * Drizzle은 대기 마이그레이션을 한 트랜잭션으로 적용해 잠금을 끝까지 쥐므로, 한 릴리스에서 푸는 기록의 시간을 모두 더해 비교한다.
 */
export const LOCK_BUDGET_MS = 2000;

/** 마이그레이션 경로(`…/drizzle/<폴더>/migration.sql`)의 폴더 이름. 기록 파일은 이 이름으로 마이그레이션을 가리킨다. */
export const migrationFolder = (path) => path.split("/").at(-2);

/** 경로가 있는 이유를 마이그레이션 경로마다 묶는다. 적용 순서(경로 이름순)를 지킨다. */
function byMigration(findings) {
  const groups = new Map();
  for (const finding of findings.filter(({ path }) => path !== null).sort((left, right) => left.path.localeCompare(right.path))) {
    groups.set(finding.path, [...(groups.get(finding.path) ?? []), finding]);
  }
  return groups;
}

/** 마이그레이션 경로마다 그 커밋의 기록을 읽는다. `migrations`는 `{ path, sql }` 목록, `recordOf(folder)`는 기록 내용 또는 null이다. */
function readRecords({ findings, migrations, recordOf, now }) {
  const sqlOf = new Map(migrations.map(({ path, sql }) => [path, sql]));
  const records = new Map();
  for (const path of byMigration(findings).keys()) {
    const folder = migrationFolder(path);
    records.set(path, { folder, ...readRehearsalRecord({ folder, text: recordOf(folder), sql: sqlOf.get(path), now }) });
  }
  return records;
}

const formatMs = (ms) => `${Math.round(ms).toLocaleString("en-US")}ms`;

/**
 * PR 검사·`workflow:pr`용: 이 PR이 새로 더한 마이그레이션 중 운영 시험이 필요한 것마다 칸이 맞는 기록이 있는가. 순수 함수다.
 * - 경로 없는 이유(이미 릴리스된 마이그레이션 고치기·읽지 못함)는 시험으로 풀 수 없어 늘 막는다.
 * - 사람이 낼 문장과 문턱을 넘는 시간은 막지 않는다. 병합하면 자동 릴리스가 멈춘다는 것을 `notes`로 알린다.
 */
export function judgeMigrationProof({ safety, migrations = [], recordOf = () => null, now }) {
  const findings = safety?.findings ?? [];
  if (findings.length === 0) return { applies: false, ok: true, folders: [], problems: [], notes: [] };

  const problems = findings.filter(({ path }) => path === null).map(({ reason }) => `운영 시험으로 풀 수 없습니다: ${reason}`);
  const records = readRecords({ findings, migrations, recordOf, now });
  const notes = [];
  const unrecorded = [];
  let lockMs = 0;
  for (const [path, list] of byMigration(findings)) {
    const { folder, record, problems: recordProblems } = records.get(path);
    problems.push(...recordProblems);
    if (!record) {
      unrecorded.push(folder);
      continue;
    }
    if (list.some(({ kind }) => kind !== FINDING_KIND.lock)) notes.push(`${folder}: 사람이 낼 문장이 있어 병합하면 자동 릴리스가 멈추고 사람이 태그합니다.`);
    else lockMs += record.statementsMs;
  }
  if (lockMs > LOCK_BUDGET_MS) {
    notes.push(`잠금·훑기 문장의 실행 시간 합(${formatMs(lockMs)})이 문턱(${formatMs(LOCK_BUDGET_MS)})을 넘어 병합하면 자동 릴리스가 멈춥니다. 나눠 내면(NOT VALID 뒤 VALIDATE, backfill은 밖에서) 자동으로 나갑니다.`);
  }
  const folders = [...byMigration(findings).keys()].map(migrationFolder);
  return { applies: true, ok: problems.length === 0, folders, unrecorded, problems, notes, reasons: safety.reasons };
}

/**
 * 병합 뒤 릴리스 판정용: 잠금·훑기 이유 중 그 마이그레이션의 기록이 맞고, 이번 릴리스에서 푸는 기록의 시간 합이 문턱 아래인 것을
 * 보류 사유에서 뺀다. 남는 이유에는 왜 남았는지를 붙인다. 순수 함수다. `recordOf(folder)`는 그 릴리스 커밋의 기록 내용 또는 null이다.
 */
export function waiveProvenFindings({ safety, migrations = [], recordOf = () => null, now }) {
  const findings = safety.findings ?? [];
  const records = readRecords({ findings, migrations, recordOf, now });
  // 한 마이그레이션에 사람이 낼 문장이 섞이면 그 마이그레이션 때문에 어차피 보류된다. 잠금·훑기 이유만 빼면 요약에 "보류하지 않음"이
  // 찍히면서 같은 마이그레이션으로 보류되고, 시간 합도 PR 검사(`judgeMigrationProof`)와 달라진다. 그래서 마이그레이션 단위로 푼다.
  const allLock = new Set(
    [...byMigration(findings)].filter(([, list]) => list.every(({ kind }) => kind === FINDING_KIND.lock)).map(([path]) => path),
  );
  const provable = (finding) => finding.path !== null && allLock.has(finding.path) && records.get(finding.path).record !== null;
  const waivedPaths = [...new Set(findings.filter(provable).map(({ path }) => path))];
  const totalMs = waivedPaths.reduce((sum, path) => sum + records.get(path).record.statementsMs, 0);
  const overBudget = totalMs > LOCK_BUDGET_MS;

  const why = (finding) => {
    if (finding.path === null || finding.kind !== FINDING_KIND.lock) return "사람이 낼 문장입니다";
    if (!allLock.has(finding.path)) return "같은 마이그레이션에 사람이 낼 문장이 있습니다";
    const { record, problems } = records.get(finding.path);
    if (!record) return problems.join(" ");
    return `이번 릴리스의 잠금·훑기 실행 시간 합(${formatMs(totalMs)})이 문턱(${formatMs(LOCK_BUDGET_MS)})을 넘습니다`;
  };
  const kept = findings.filter((finding) => overBudget || !provable(finding));
  const waived = overBudget
    ? []
    : waivedPaths.map((path) => ({ path, folder: records.get(path).folder, statementsMs: records.get(path).record.statementsMs }));
  return {
    safe: kept.length === 0,
    reasons: kept.map((finding) => `${finding.reason} — ${why(finding)}`),
    findings: kept,
    waived,
    totalMs,
  };
}

/** 판정 결과를 사람이 읽는 글로 쓴다. `workflow:pr`과 CI 로그가 같은 꼴을 쓴다. */
export function describeProofVerdict(verdict) {
  if (!verdict.applies) return "운영 시험이 필요한 마이그레이션 문장이 없어 운영 시험 기록을 보지 않습니다.";
  const head = ["마이그레이션에 운영 시험이 필요한 문장이 있습니다:", ...verdict.reasons.map((reason) => `  ${reason}`)];
  if (verdict.ok) {
    const tail = verdict.notes.length > 0 ? verdict.notes : ["병합 뒤 자동 릴리스가 이 문장으로 보류되지 않습니다."];
    return [...head, "운영 시험 기록이 갖춰졌습니다.", ...tail].join("\n");
  }
  return [
    ...head,
    "병합 전에 운영에서 되감기 시험을 하고 그 기록을 커밋하세요. 절차와 명령은 docs/operations/main-authority-cutover.md",
    "\"운영 시험이 필요한 마이그레이션\" 절(ADR 0130)입니다.",
    ...verdict.problems.map((problem) => `- ${problem}`),
    ...(verdict.unrecorded.length > 0
      ? [
          "",
          `  pnpm workflow:migration-rehearsal -- script ${verdict.unrecorded.join(" ")} > <저장소 밖 폴더>/rehearsal.sql`,
          "  (운영 psql로 rehearsal.sql을 돌려 출력 전체를 rehearsal.out에 받는다)",
          "  pnpm workflow:migration-rehearsal -- record <저장소 밖 폴더>/rehearsal.out",
          `  → ${verdict.unrecorded.map(rehearsalPath).join(", ")}를 커밋한다`,
        ]
      : []),
  ].join("\n");
}

function command(name, args) {
  const result = spawnSync(name, args, { encoding: "utf8", shell: false, windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`${name} ${args.slice(0, 3).join(" ")} 실패: ${(result.stderr || "").trim()}`);
  return result.stdout;
}

/**
 * CI 진입점: PR 병합 커밋(HEAD)과 첫 부모(base) 사이에 새로 더한 마이그레이션을 판정한다(checkout fetch-depth 2). 기록은 같은
 * 커밋의 tree에서 읽는다 — 기록을 커밋해 push하면 CI가 다시 돌며 같은 파일로 판정한다.
 */
async function main() {
  if (process.env.GITHUB_EVENT_NAME !== "pull_request") {
    process.stdout.write("pull request 회차가 아니라 운영 시험 기록을 보지 않습니다.\n");
    return;
  }
  // 파서(libpg-query)는 진입점에서만 부른다. 판정 함수만 쓰는 `workflow:pr`·`cli.mjs`가 의존성 설치 없이 import되게 한다.
  const { judgeMigrationRange } = await import("./migration-range.mjs");
  const git = (args) => command("git", args);
  const { changes, safety } = await judgeMigrationRange({ base: "HEAD^1", head: "HEAD", git });
  const verdict = judgeMigrationProof({
    safety,
    migrations: changes.migrations,
    recordOf: (folder) => committedRecord(git, "HEAD", folder),
    now: Date.now(),
  });
  process.stdout.write(`${describeProofVerdict(verdict)}\n`);
  if (!verdict.ok) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    process.stderr.write(`운영 시험 기록 판정 실패: ${error?.message ?? String(error)}\n`);
    process.exitCode = 1;
  });
}

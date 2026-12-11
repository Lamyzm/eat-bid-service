/**
 * @module 책임: 사람이 운영 되감기 시험을 해야 하는 마이그레이션이 든 pull request의 본문에서 시험 증거 절(`## 운영 마이그레이션
 * 시험`)을 읽고 판정해, PR CI·`pnpm workflow:pr`·병합 뒤 릴리스 판정이 같은 규칙으로 그 시험을 병합 전에 끝냈는지 보게 한다(ADR 0119 결정 3).
 *
 * 왜 병합 전인가: 판정기가 보류한 문장이 main에 들어오면 직전 태그 이후 누적 변경을 보는 자동 릴리스가 사람이 그 릴리스를 낼 때까지
 * 뒤 병합을 모두 묶는다(2026-12-11 #634 색인 마이그레이션 → #827 미배포). 시험을 병합 전에 끝내면 그 문장은 보류 사유가 아니다.
 * 이 게이트는 시험이 잘 됐는지 보지 않는다 — 누가 언제 어느 역할로 몇 초 걸려 ROLLBACK까지 돌렸는지 기록의 구조만 본다(AGENTS 22).
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** 본문에서 찾는 절 머리. 디자인 리뷰 절(`design-review.mjs`)과 같은 `## 머리` + `- 라벨: 값` 꼴이다. */
export const PROOF_HEADING = "## 운영 마이그레이션 시험";

/**
 * 시험은 운영 migration Job과 같은 역할로 돈다. 소유자·권한 오류는 이 역할에서만 보인다 — 레거시 public 표는 소유자가 `eatbid`라
 * migrator가 지울 수 없었는데 CI의 일회용 DB에는 그 표가 없었다(runtime-and-deployment "사람이 내는 마이그레이션 릴리스").
 */
export const MIGRATOR_ROLE = "eatbid_migrator";

const MIGRATIONS_LABEL = "마이그레이션";
const AT_LABEL = "시각";
const ROLE_LABEL = "역할";
const DURATION_LABEL = "걸린 시간";
const RESULT_LABEL = "결과";

/** 시각은 시간대를 붙인 ISO 8601이다. 시간대 없는 시각은 KST인지 UTC인지 읽는 사람이 다르게 본다. */
const AT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/u;
/** 걸린 시간은 단위가 붙은 수다. 큰 표 훑기가 앱을 몇 초 막는지가 태그 시각을 고르는 근거라 수가 빠지면 증거가 아니다. */
const DURATION_PATTERN = /^\d+(\.\d+)?\s*(ms|밀리초|s|초|분|min)(?![\p{L}\p{N}])/u;
/** 시각이 미래면 미리 써 둔 기록이다. CI 시계와 사람 시계의 차이만 봐준다. */
const CLOCK_SKEW_MS = 10 * 60 * 1000;

/** 마이그레이션 경로(`…/drizzle/<폴더>/migration.sql`)의 폴더 이름. 증거 절은 이 이름으로 마이그레이션을 가리킨다. */
export const migrationFolder = (path) => path.split("/").at(-2);

/**
 * 본문을 채울 꼴. 실패 문구와 runbook이 같은 꼴을 보인다. 사람이 재야 하는 칸은 `<…>` 빈칸이라, 채우지 않고 붙여 넣으면 판정이
 * 빈칸으로 보고 막는다 — 예시 값을 증거로 착각하고 넘기는 길을 남기지 않는다.
 */
export function proofTemplate(folders = ["<마이그레이션 폴더 이름>"]) {
  return [
    PROOF_HEADING,
    "",
    `- ${MIGRATIONS_LABEL}: ${folders.map((folder) => `\`${folder}\``).join(", ")}`,
    `- ${AT_LABEL}: <시험을 마친 시각, 예: 2026-12-11T15:20+09:00>`,
    `- ${ROLE_LABEL}: ${MIGRATOR_ROLE}`,
    `- ${DURATION_LABEL}: <begin부터 rollback까지, 예: 3.4초>`,
    `- ${RESULT_LABEL}: <ROLLBACK 확인과 권한·소유자 오류 유무>`,
  ].join("\n");
}

/** `## 운영 마이그레이션 시험`부터 다음 `## ` 머리 앞까지를 자른다. 없으면 null이다. */
function extractSection(body) {
  const lines = String(body ?? "").replace(/\r\n?/gu, "\n").split("\n");
  const start = lines.findIndex((line) => line.trim() === PROOF_HEADING);
  if (start === -1) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^##\s/u.test(line));
  return (end === -1 ? rest : rest.slice(0, end)).join("\n");
}

/** `- 라벨: 값` 줄을 라벨→값으로 모은다. 템플릿 빈칸(`<…>`)은 값이 아니다. */
function readFields(section) {
  const fields = new Map();
  for (const line of section.split("\n")) {
    const match = line.match(/^\s*[-*]\s*([^:：]+?)\s*[:：]\s*(.*)$/u);
    if (!match) continue;
    const label = match[1].replaceAll("`", "").trim();
    if (!fields.has(label)) fields.set(label, match[2].replace(/<[^>]*>/gu, "").trim());
  }
  return fields;
}

/**
 * 본문의 증거 절을 읽는다. 순수 함수다. `migrations`는 절이 가리키는 마이그레이션 폴더 이름이고, `problems`가 비어야 증거로 쓴다.
 * `now`는 판정 시각(epoch ms)이다 — 미래 시각의 기록을 거른다.
 */
export function readMigrationProof(body, { now }) {
  const section = extractSection(body);
  if (section === null) return { present: false, migrations: [], problems: [`본문에 \`${PROOF_HEADING}\` 절이 없습니다.`] };

  const fields = readFields(section);
  const problems = [];
  const migrations = String(fields.get(MIGRATIONS_LABEL) ?? "")
    .split(/[\s,，、]+/u)
    .map((name) => name.replaceAll("`", "").trim())
    .filter(Boolean);
  if (migrations.length === 0) problems.push(`\`${MIGRATIONS_LABEL}\` 줄에 시험한 마이그레이션 폴더 이름을 적으세요.`);

  const at = String(fields.get(AT_LABEL) ?? "");
  if (!AT_PATTERN.test(at) || Number.isNaN(Date.parse(at))) {
    problems.push(`\`${AT_LABEL}\` 줄에 시간대를 붙인 시험 시각을 적으세요(예: 2026-12-11T15:20+09:00).`);
  } else if (Date.parse(at) > now + CLOCK_SKEW_MS) {
    problems.push(`\`${AT_LABEL}\` ${at}이 지금보다 뒤입니다. 시험을 마친 시각을 적으세요.`);
  }

  if (String(fields.get(ROLE_LABEL) ?? "").replaceAll("`", "").trim() !== MIGRATOR_ROLE) {
    problems.push(`\`${ROLE_LABEL}\` 줄은 \`${MIGRATOR_ROLE}\`이어야 합니다. 운영 migration Job과 같은 역할로 시험해야 권한·소유자 오류가 보입니다.`);
  }

  if (!DURATION_PATTERN.test(String(fields.get(DURATION_LABEL) ?? ""))) {
    problems.push(`\`${DURATION_LABEL}\` 줄에 단위를 붙인 수를 적으세요(예: 3.4초, 850ms).`);
  }

  if (!/\brollback\b/iu.test(String(fields.get(RESULT_LABEL) ?? ""))) {
    problems.push(`\`${RESULT_LABEL}\` 줄에 ROLLBACK으로 되감은 것을 적으세요. 운영 시험은 \`begin; … rollback;\`으로만 합니다.`);
  }

  return { present: true, migrations, problems };
}

/**
 * 안전 판정과 PR 본문으로 병합해도 되는지 가른다. 순수 함수다.
 * - 경로 없는 이유(이미 릴리스된 마이그레이션 고치기·읽지 못함)는 시험으로 풀 수 없어 늘 막는다. main에 들어오면 릴리스를 묶는다.
 * - 경로 있는 이유는 증거 절이 그 폴더를 가리키고 칸이 모두 맞으면 풀린다.
 */
export function judgeMigrationProof({ safety, body, now }) {
  const findings = safety?.findings ?? [];
  if (findings.length === 0) return { applies: false, ok: true, folders: [], problems: [] };

  const problems = findings
    .filter(({ path }) => path === null)
    .map(({ reason }) => `운영 시험으로 풀 수 없습니다: ${reason}`);
  const folders = [...new Set(findings.filter(({ path }) => path !== null).map(({ path }) => migrationFolder(path)))];
  if (folders.length > 0) {
    const proof = readMigrationProof(body, { now });
    problems.push(...proof.problems);
    if (proof.present) {
      for (const folder of folders.filter((name) => !proof.migrations.includes(name))) {
        problems.push(`\`${MIGRATIONS_LABEL}\` 줄에 \`${folder}\`이 없습니다. 사람이 시험할 문장이 든 마이그레이션은 모두 적어야 합니다.`);
      }
    }
  }
  return { applies: true, ok: problems.length === 0, folders, problems, reasons: safety.reasons };
}

/**
 * 병합 뒤 릴리스 판정용: 마이그레이션 경로마다 그것을 들여온 PR의 본문(`sources`: 경로 → `[{ pullRequest, body }]`)에 칸이 맞는
 * 증거가 그 폴더를 가리키면 그 경로의 이유를 뺀다. 경로 없는 이유는 그대로 남아 보류한다. 순수 함수다.
 */
export function waiveProvenFindings({ safety, sources, now }) {
  const waived = [];
  const proven = new Map();
  for (const [path, candidates] of sources) {
    const hit = candidates.find(({ body }) => {
      const proof = readMigrationProof(body, { now });
      return proof.problems.length === 0 && proof.migrations.includes(migrationFolder(path));
    });
    if (hit) proven.set(path, hit.pullRequest);
  }
  const findings = (safety.findings ?? []).filter((finding) => {
    if (finding.path === null || !proven.has(finding.path)) return true;
    waived.push({ ...finding, pullRequest: proven.get(finding.path) });
    return false;
  });
  return { safe: findings.length === 0, reasons: findings.map(({ reason }) => reason), findings, waived };
}

/** 판정 결과를 사람이 읽는 글로 쓴다. `workflow:pr`과 CI 로그가 같은 꼴을 쓴다. */
export function describeProofVerdict(verdict) {
  if (!verdict.applies) return "사람이 운영 시험할 마이그레이션 문장이 없어 운영 마이그레이션 시험 절을 보지 않습니다.";
  const head = ["마이그레이션에 사람이 운영 시험할 문장이 있습니다:", ...verdict.reasons.map((reason) => `  ${reason}`)];
  if (verdict.ok) return [...head, "운영 마이그레이션 시험 절이 갖춰졌습니다. 병합 뒤 자동 릴리스가 이 문장으로 보류되지 않습니다."].join("\n");
  return [
    ...head,
    "병합 전에 운영에서 되감기 시험을 하고 그 기록을 본문에 남기세요. 절차는 docs/operations/main-authority-cutover.md",
    "\"운영 시험이 필요한 마이그레이션\" 절(ADR 0119 결정 3)이고, 꼴은 아래와 같습니다.",
    ...verdict.problems.map((problem) => `- ${problem}`),
    "",
    proofTemplate(verdict.folders.length > 0 ? verdict.folders : undefined),
  ].join("\n");
}

function command(name, args) {
  const result = spawnSync(name, args, { encoding: "utf8", shell: false, windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`${name} ${args.slice(0, 3).join(" ")} 실패: ${(result.stderr || "").trim()}`);
  return result.stdout.trim();
}

/**
 * CI 진입점: PR 병합 커밋(HEAD)과 첫 부모(base) 사이의 마이그레이션을 판정한다(checkout fetch-depth 2). 본문은 이벤트 payload가
 * 아니라 GitHub에서 지금 읽는다 — 본문을 고친 뒤 실패한 job만 다시 돌리면 고친 본문으로 판정받게 하려는 것이다.
 */
async function main() {
  if (process.env.GITHUB_EVENT_NAME !== "pull_request") {
    process.stdout.write("pull request 회차가 아니라 운영 마이그레이션 시험 절을 보지 않습니다.\n");
    return;
  }
  const repository = process.env.GITHUB_REPOSITORY;
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  const number = event.pull_request.number;
  // 파서(libpg-query)는 진입점에서만 부른다. 판정 함수만 쓰는 `workflow:pr`·`cli.mjs`가 의존성 설치 없이 import되게 한다.
  const { judgeMigrationRange } = await import("./migration-range.mjs");
  const { safety } = await judgeMigrationRange({ base: "HEAD^1", head: "HEAD", git: (args) => command("git", args) });
  const body = safety.safe ? "" : command("gh", ["api", `repos/${repository}/pulls/${number}`, "--jq", ".body // empty"]);
  const verdict = judgeMigrationProof({ safety, body, now: Date.now() });
  process.stdout.write(`${describeProofVerdict(verdict)}\n`);
  if (!verdict.ok) {
    process.stdout.write(
      `본문을 고친 뒤 실패한 job만 다시 돌리세요: gh run rerun ${process.env.GITHUB_RUN_ID ?? "<run id>"} --failed\n`,
    );
    process.exitCode = 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    process.stderr.write(`운영 마이그레이션 시험 판정 실패: ${error?.message ?? String(error)}\n`);
    process.exitCode = 1;
  });
}

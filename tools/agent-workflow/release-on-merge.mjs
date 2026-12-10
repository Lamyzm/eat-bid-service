/** @module 책임: main 병합마다 자동 릴리스를 할지·보류할지 판정하고(마이그레이션은 안전 판정을 거쳐), 하면 다음 patch annotated tag를 만든 뒤 그 태그 ref에서 build.yml을 부르는 절차를 소유한다. */
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { judgeMigrationSafety } from "./migration-safety.mjs";
import { composeTagMessage, planTag } from "./tag.mjs";
import { collectValidationEvidence } from "./validation-evidence.mjs";

const RELEASE_TAG = /^release\/v(\d+)\.(\d+)\.(\d+)$/u;
/** 이 경로가 바뀐 릴리스는 마이그레이션 안전 판정을 거친다(ADR 0091). */
export const MIGRATION_PATH = "packages/db/drizzle";
export const HOLD_ISSUE_TITLE = "자동 릴리스 보류: 사람이 릴리스할 병합이 있다";
const BOT = { name: "github-actions[bot]", email: "41898282+github-actions[bot]@users.noreply.github.com" };

/** 릴리스 태그 이름 목록에서 semver가 가장 큰 것을 고르고 다음 patch 버전을 낸다. */
export function nextPatchVersion(tagNames) {
  const versions = tagNames
    .map((name) => RELEASE_TAG.exec(name))
    .filter(Boolean)
    .map((match) => match.slice(1, 4).map(Number))
    .sort((left, right) => left[0] - right[0] || left[1] - right[1] || left[2] - right[2]);
  const latest = versions.at(-1);
  if (!latest) throw new Error("release/vX.Y.Z 태그가 하나도 없습니다. 첫 릴리스는 workflow:tag로 사람이 만듭니다.");
  return {
    latestTag: `release/v${latest.join(".")}`,
    nextVersion: `v${latest[0]}.${latest[1]}.${latest[2] + 1}`,
  };
}

/**
 * 자동 릴리스 여부를 판정한다. 순수 함수다.
 *
 * 왜 마이그레이션도 자동으로 내는가: migration Job이 잠금을 못 얻으면 되감고 쉬었다가 다시 시도하므로(55분 상한) 백업·mart가
 * 표를 쥔 시각에 동기화돼도 기다렸다가 적용한다(ADR 0091). 남는 위험은 지우기·다시 쓰기·큰 표 훑기라, 그런 문장이 있거나
 * 판정할 수 없는 문장이 있으면 사람에게 넘긴다(`migration-safety.mjs`). 저장소 변수로 마이그레이션 자동 반영만 끌 수 있다.
 * 직전 태그 이후 누적 변경을 보므로, 사람에게 넘긴 마이그레이션 뒤의 병합들도 사람이 그 릴리스를 낼 때까지 함께 멈춘다.
 * 마이그레이션 없는 코드만 먼저 내보내면 마이그레이션을 전제로 짠 코드가 옛 스키마 위에서 돌 수 있기 때문이다.
 *
 * 왜 검증 증거를 다시 요구하는가: main ruleset이 PR 초록을 강제하지만, 이 workflow가 태그를 찍는 순간 그 tree를
 * 보증한 회차를 태그 메시지에 남겨야 build의 preflight와 사람이 같은 근거를 본다(ADR 0080).
 */
export function judgeAutoRelease({
  alreadyTagged = false,
  migrationPaths = [],
  migrationSafety = { safe: true, reasons: [] },
  migrationsEnabled = true,
  validation = undefined,
}) {
  if (alreadyTagged) return { action: "skip", reasons: ["이 커밋에는 이미 릴리스 태그가 있습니다."] };
  const reasons = [];
  if (migrationPaths.length > 0 && !migrationsEnabled) {
    reasons.push(`마이그레이션 자동 반영이 꺼져 있습니다(EATBID_AUTO_RELEASE_MIGRATIONS=off): ${migrationPaths.join(", ")}`);
  } else if (migrationPaths.length > 0 && !migrationSafety.safe) {
    reasons.push("마이그레이션에 사람이 운영 시험 뒤 반영할 문장이 있습니다:", ...migrationSafety.reasons.map((reason) => `  ${reason}`));
  }
  if (!validation?.ok) {
    const seen = validation?.reasons?.length ? validation.reasons.join("; ") : "회차 없음";
    reasons.push(`이 tree를 초록으로 검증한 validate 회차가 없습니다: ${seen}`);
  }
  return reasons.length > 0 ? { action: "hold", reasons } : { action: "release", reasons };
}

/** 보류 issue 본문. 사람이 할 일을 issue 안에서 끝까지 읽을 수 있게 쓴다. */
export function composeHoldNote({ sha, latestTag, reasons, runUrl }) {
  return [
    `main \`${sha.slice(0, 8)}\` 병합은 자동 릴리스하지 않았습니다(직전 릴리스 \`${latestTag}\`).`,
    "",
    ...reasons.map((reason) => `- ${reason}`),
    "",
    "사람이 릴리스합니다: docs/architecture/runtime-and-deployment.md의 \"사람이 내는 마이그레이션 릴리스\" 절차대로 운영에서",
    "migrator 역할로 BEGIN…ROLLBACK 시험을 한 뒤 `pnpm workflow:tag -- vX.Y.Z`로 태그합니다. 그 태그 뒤의 병합부터 자동 릴리스가",
    "다시 돕니다. 릴리스한 뒤 이 issue를 닫습니다.",
    "",
    `실행: ${runUrl}`,
  ].join("\n");
}

function run(command, args, { input } = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", input, shell: false, windowsHide: true });
  if (result.status !== 0) throw new Error(`${command} ${args.slice(0, 3).join(" ")} 실패: ${(result.stderr || "").trim()}`);
  return result.stdout.trim();
}

function summary(text) {
  process.stdout.write(`${text}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
}

/** 같은 제목의 열린 보류 issue가 있으면 댓글을 달고, 없으면 연다. 병합마다 issue가 쌓이지 않게 한다. */
function recordHold(repository, body) {
  const open = JSON.parse(
    run("gh", ["issue", "list", "--repo", repository, "--state", "open", "--search", `"${HOLD_ISSUE_TITLE}" in:title`, "--json", "number,title"]),
  ).find((issue) => issue.title === HOLD_ISSUE_TITLE);
  if (open) run("gh", ["issue", "comment", String(open.number), "--repo", repository, "--body", body]);
  else run("gh", ["issue", "create", "--repo", repository, "--title", HOLD_ISSUE_TITLE, "--body", body]);
}

/**
 * 직전 릴리스 이후 마이그레이션 변경을 모은다. 입력은 `git diff --name-status -z`의 NUL 구분 출력이다 — 줄 단위 출력은
 * core.quotePath가 한글 등 비ASCII 경로를 따옴표로 감싸 `migration.sql` 끝맺음 판정을 속인다(2026-12-10 반증 리뷰).
 * 새로 더한 `migration.sql`은 적용 순서(폴더 이름 = 시각)대로 내용을 읽고, 직전 릴리스에 이미 있던 `migration.sql`을
 * 고치거나 지우거나 옮긴 것은 따로 센다. 읽지 못한 `migration.sql`은 `unreadable`에 넣어 판정기가 보류하게 한다.
 */
export function collectMigrationChanges(nameStatusZ, readFile) {
  const fields = nameStatusZ.split("\0");
  const paths = [];
  const added = [];
  const modifiedExisting = [];
  for (let index = 0; index < fields.length; ) {
    const status = fields[index];
    if (!status) {
      index += 1;
      continue;
    }
    const pathCount = /^[RC]/u.test(status) ? 2 : 1;
    const entryPaths = fields.slice(index + 1, index + 1 + pathCount);
    index += 1 + pathCount;
    const path = entryPaths.at(-1);
    paths.push(path);
    if (status === "A" && path.endsWith("/migration.sql")) added.push(path);
    else if (entryPaths.some((candidate) => candidate.endsWith("/migration.sql"))) modifiedExisting.push(entryPaths[0]);
  }
  added.sort();
  const migrations = [];
  const unreadable = [];
  for (const path of added) {
    try {
      migrations.push({ path, sql: readFile(path) });
    } catch {
      unreadable.push(path);
    }
  }
  return { paths, modifiedExisting, migrations, unreadable };
}

/** 직전 릴리스 커밋에 있던 마이그레이션 SQL을 적용 순서대로 읽는다. 판정기가 제약 교체와 이미 만든 extension을 알아보는 데 쓴다. */
function priorMigrationSql(commit) {
  return run("git", ["-c", "core.quotePath=false", "ls-tree", "-r", "-z", "--name-only", commit, "--", MIGRATION_PATH])
    .split("\0")
    .filter((path) => path.endsWith("/migration.sql"))
    .sort()
    .map((path) => run("git", ["show", `${commit}:${path}`]));
}

/** workflow 진입점: checkout(전체 이력·태그)에서 GITHUB_SHA를 판정한다. */
export async function runReleaseOnMerge({ env = process.env } = {}) {
  const repository = env.GITHUB_REPOSITORY;
  const sha = env.GITHUB_SHA;
  if (!repository || !sha) throw new Error("GITHUB_REPOSITORY와 GITHUB_SHA가 필요합니다.");
  const runUrl = `${env.GITHUB_SERVER_URL}/${repository}/actions/runs/${env.GITHUB_RUN_ID}`;

  const tagNames = run("git", ["tag", "--list", "release/v*"]).split("\n").filter(Boolean);
  const { latestTag, nextVersion } = nextPatchVersion(tagNames);
  const alreadyTagged = run("git", ["tag", "--points-at", sha, "--list", "release/v*"]).length > 0;
  const latestCommit = run("git", ["rev-parse", `${latestTag}^{commit}`]);
  const changes = collectMigrationChanges(
    run("git", ["-c", "core.quotePath=false", "diff", "--name-status", "-z", "--find-renames", latestCommit, sha, "--", MIGRATION_PATH]),
    (path) => run("git", ["show", `${sha}:${path}`]),
  );
  const migrationSafety = await judgeMigrationSafety({ ...changes, priorSql: changes.paths.length > 0 ? priorMigrationSql(latestCommit) : [] });
  const validation = alreadyTagged ? undefined : collectValidationEvidence({ repository, sha });
  const verdict = judgeAutoRelease({
    alreadyTagged,
    migrationPaths: changes.paths,
    migrationSafety,
    migrationsEnabled: env.EATBID_AUTO_RELEASE_MIGRATIONS !== "off",
    validation,
  });

  if (verdict.action === "skip") {
    summary(`건너뜀: ${verdict.reasons.join(" ")}`);
    return;
  }
  if (verdict.action === "hold") {
    const body = composeHoldNote({ sha, latestTag, reasons: verdict.reasons, runUrl });
    recordHold(repository, body);
    summary(`보류: ${verdict.reasons.join(" / ")}`);
    return;
  }

  const subject = run("git", ["log", "-1", "--format=%s", sha]);
  const message = composeTagMessage({ version: nextVersion, sha, subject, evidence: validation.evidence });
  const plan = planTag({ version: nextVersion, sha, message: `${message}\n\n자동 릴리스: ${runUrl}`, tagger: BOT });
  const tagSha = run("gh", ["api", "-X", "POST", `repos/${repository}/git/tags`, "--input", "-", "--jq", ".sha"], { input: JSON.stringify(plan.object) });
  run("gh", ["api", "-X", "POST", `repos/${repository}/git/refs`, "--input", "-", "--jq", ".ref"], { input: JSON.stringify(plan.ref(tagSha)) });
  // GITHUB_TOKEN이 만든 tag push는 workflow를 띄우지 않는다(재귀 방지). workflow_dispatch는 그 예외라 태그 ref에서
  // build.yml을 직접 부른다. github.ref·workflow_ref가 태그를 가리키므로 서명 identity는 사람이 태그했을 때와 같다.
  run("gh", ["workflow", "run", "build.yml", "--repo", repository, "--ref", plan.tag]);
  const withMigrations = changes.migrations.length > 0 ? ` 마이그레이션 ${changes.migrations.length}개를 잠금 재시도로 적용합니다.` : "";
  summary(`릴리스: ${plan.tag} → ${sha.slice(0, 8)} (${subject}), build.yml을 불렀습니다.${withMigrations}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    await runReleaseOnMerge();
  } catch (error) {
    process.stderr.write(`자동 릴리스 실패: ${error?.message ?? String(error)}\n`);
    process.exitCode = 1;
  }
}

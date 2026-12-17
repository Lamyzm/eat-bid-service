/** @module 책임: main 병합마다 자동 릴리스를 할지·보류할지 판정하고(마이그레이션은 안전 판정과 병합 전 운영 시험 증거를 거쳐), 하면 다음 patch annotated tag를 만든 뒤 그 태그 ref에서 build.yml을 부르는 절차를 소유한다. */
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { migrationFolder, waiveProvenFindings } from "./migration-proof.mjs";
import { judgeMigrationRange } from "./migration-range.mjs";
import { composeTagMessage, planTag } from "./tag.mjs";
import { collectValidationEvidence } from "./validation-evidence.mjs";

const RELEASE_TAG = /^release\/v(\d+)\.(\d+)\.(\d+)$/u;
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
 * 마이그레이션 없는 코드만 먼저 내보내면 마이그레이션을 전제로 짠 코드가 옛 스키마 위에서 돌 수 있기 때문이다. 그래서 그 시험을
 * 병합 전으로 앞당겼다(ADR 0119 결정 3): `migrationSafety`는 PR 본문의 운영 시험 증거로 풀린 이유를 이미 뺀 판정이다.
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
    "이 보류는 PR CI의 `운영 마이그레이션 시험 증거` 검사가 막아야 할 일입니다(ADR 0119 결정 3). 증거 없이 들어온 까닭을 이 issue에 남깁니다.",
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
 * 사람이 운영 시험할 문장이 든 마이그레이션마다 그것을 들여온 병합 PR의 본문을 모은다(경로 → `[{ pullRequest, body }]`).
 * 증거는 PR 본문에만 있으므로 경로 → 그 파일을 더한 커밋 → 그 커밋을 품은 병합 PR 순서로 찾는다. 못 찾은 경로는 빈 목록이라 보류된다.
 */
function proofSources({ repository, findings, latestCommit, sha }) {
  const bodies = new Map();
  const bodyOf = (number) => {
    if (!bodies.has(number)) bodies.set(number, run("gh", ["api", `repos/${repository}/pulls/${number}`, "--jq", ".body // empty"]));
    return bodies.get(number);
  };
  const sources = new Map();
  for (const path of new Set(findings.filter((finding) => finding.path !== null).map((finding) => finding.path))) {
    const commits = run("git", ["log", "--diff-filter=A", "--format=%H", `${latestCommit}..${sha}`, "--", path]).split("\n").filter(Boolean);
    const numbers = new Set(
      commits.flatMap((commit) =>
        run("gh", ["api", `repos/${repository}/commits/${commit}/pulls`, "--jq", "[.[] | select(.merged_at != null) | .number] | join(\" \")"])
          .split(" ")
          .filter(Boolean),
      ),
    );
    sources.set(path, [...numbers].map((number) => ({ pullRequest: Number(number), body: bodyOf(number) })));
  }
  return sources;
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
  const { changes, safety } = await judgeMigrationRange({ base: latestCommit, head: sha, git: (args) => run("git", args) });
  // ADR 0119 결정 3: 병합 전에 운영 되감기 시험을 끝낸 마이그레이션의 문장은 보류 사유로 세지 않는다. 적용은 그대로 migration Job의
  // 잠금 재시도(ADR 0091)가 한다.
  const migrationSafety = safety.safe
    ? safety
    : waiveProvenFindings({ safety, sources: proofSources({ repository, findings: safety.findings, latestCommit, sha }), now: Date.now() });
  for (const { path, pullRequest } of new Map((migrationSafety.waived ?? []).map((item) => [item.path, item])).values()) {
    summary(`운영 시험 증거로 보류하지 않음: ${migrationFolder(path)} (#${pullRequest})`);
  }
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

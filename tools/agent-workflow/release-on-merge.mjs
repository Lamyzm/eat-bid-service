/** @module 책임: main 병합마다 자동 릴리스를 할지·보류할지 판정하고(마이그레이션은 안전 판정과 저장소의 운영 시험 기록을 거쳐), 하면 다음 patch annotated tag를 만든 뒤 그 태그 ref에서 build.yml을 부르는 절차를 소유한다. */
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { waiveProvenFindings } from "./migration-proof.mjs";
import { judgeMigrationRange } from "./migration-range.mjs";
import { committedRecord, rehearsalPath } from "./migration-rehearsal.mjs";
import { composeTagMessage, planTag } from "./tag.mjs";
import { collectValidationEvidence } from "./validation-evidence.mjs";

const RELEASE_TAG = /^release\/v(\d+)\.(\d+)\.(\d+)$/u;
export const HOLD_ISSUE_TITLE = "자동 릴리스 보류: 운영에 나가지 못한 병합이 있다";
/** ADR 0130 전의 보류 issue 제목. 그때 연 issue(#805)에도 댓글을 달고, 릴리스가 나가면 함께 닫는다. */
const EARLIER_HOLD_ISSUE_TITLES = ["자동 릴리스 보류: 사람이 릴리스할 병합이 있다"];

/** 이 제목이 보류 issue인가. */
export const isHoldIssue = (title) => title === HOLD_ISSUE_TITLE || EARLIER_HOLD_ISSUE_TITLES.includes(title);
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
 * 병합 전으로 앞당겼고(ADR 0119 결정 3), 기록은 저장소 파일에 둔다(ADR 0130): `migrationSafety`는 그 커밋의 운영 시험 기록으로
 * 풀린 잠금·훑기 이유를 이미 뺀 판정이다.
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
    reasons.push("운영 시험 기록으로 풀리지 않은 마이그레이션 문장이 있습니다:", ...migrationSafety.reasons.map((reason) => `  ${reason}`));
  }
  if (!validation?.ok) {
    const seen = validation?.reasons?.length ? validation.reasons.join("; ") : "회차 없음";
    reasons.push(`이 tree를 초록으로 검증한 validate 회차가 없습니다: ${seen}`);
  }
  return reasons.length > 0 ? { action: "hold", reasons } : { action: "release", reasons };
}

/** 보류 issue 본문. 보류를 푸는 길을 issue 안에서 끝까지 읽을 수 있게 쓴다. 기록으로 풀 수 있는 보류와 사람이 낼 보류는 길이 다르다. */
export function composeHoldNote({ sha, latestTag, reasons, runUrl }) {
  return [
    `main \`${sha.slice(0, 8)}\` 병합은 자동 릴리스하지 않았습니다(직전 릴리스 \`${latestTag}\`).`,
    "",
    ...reasons.map((reason) => `- ${reason}`),
    "",
    "푸는 길은 이유마다 다릅니다(ADR 0130).",
    `- 운영 시험 기록이 없거나 틀린 잠금·훑기 문장: 운영에서 되감기 시험을 하고 기록(\`${rehearsalPath("<폴더>")}\`)을 더하는 PR을 냅니다.`,
    "  그 PR이 병합되면 자동 릴리스가 다시 판정해 직전 태그 이후 변경을 모두 냅니다. 절차는 docs/operations/main-authority-cutover.md",
    "  \"운영 시험이 필요한 마이그레이션\" 절입니다.",
    "- 사람이 낼 문장(지우기·이름이나 타입 바꾸기·행 고치기·판정 불가)이나 문턱을 넘는 실행 시간: 사람이",
    "  docs/architecture/runtime-and-deployment.md의 \"사람이 내는 마이그레이션 릴리스\" 절차대로 운영에서 migrator 역할로",
    "  BEGIN…ROLLBACK 시험을 한 뒤 `pnpm workflow:tag -- vX.Y.Z`로 태그합니다. 그 태그 뒤의 병합부터 자동 릴리스가 다시 돕니다.",
    "",
    "다음 자동 릴리스가 나가면 이 issue에 그 태그를 남기고 스스로 닫습니다. 기록 없는 잠금·훑기 문장은 PR CI의 `운영 마이그레이션 시험 증거`",
    "검사가 병합 전에 막아야 할 일입니다.",
    "",
    `실행: ${runUrl}`,
  ].join("\n");
}

export function run(command, args, { input } = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", input, shell: false, windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`${command} ${args.slice(0, 3).join(" ")} 실패: ${(result.error?.message ?? result.stderr ?? "").trim()}`);
  return result.stdout.trim();
}

function summary(text) {
  process.stdout.write(`${text}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
}

/** 보류가 풀린 뒤 보류 issue에 남기는 글. 릴리스는 직전 태그 이후 누적 변경을 내므로 그 앞의 보류는 모두 풀렸다. */
export function composeReleasedNote({ tag, sha, runUrl }) {
  return `\`${tag}\`(main \`${sha.slice(0, 8)}\`) 자동 릴리스가 이 보류 뒤의 병합을 모두 냈습니다. 보류가 풀려 닫습니다.\n\n실행: ${runUrl}`;
}

function openHoldIssues(repository) {
  return JSON.parse(
    run("gh", ["issue", "list", "--repo", repository, "--state", "open", "--search", "\"자동 릴리스 보류\" in:title", "--json", "number,title"]),
  ).filter((issue) => isHoldIssue(issue.title));
}

/** 열린 보류 issue가 있으면 댓글을 달고, 없으면 연다. 병합마다 issue가 쌓이지 않게 한다. */
function recordHold(repository, body) {
  const [open] = openHoldIssues(repository);
  if (open) run("gh", ["issue", "comment", String(open.number), "--repo", repository, "--body", body]);
  else run("gh", ["issue", "create", "--repo", repository, "--title", HOLD_ISSUE_TITLE, "--body", body]);
}

/** 릴리스가 나가면 열린 보류 issue를 닫는다. 닫기에 실패해도 릴리스는 이미 나갔으므로 실패로 올리지 않고 요약에 남긴다. */
function closeHolds(repository, note) {
  try {
    for (const { number } of openHoldIssues(repository)) {
      run("gh", ["issue", "close", String(number), "--repo", repository, "--comment", note]);
      summary(`보류 issue #${number}를 닫았습니다.`);
    }
  } catch (error) {
    summary(`보류 issue를 닫지 못했습니다(릴리스는 나갔습니다): ${error?.message ?? String(error)}`);
  }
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
  const git = (args) => run("git", args);
  const { changes, safety } = await judgeMigrationRange({ base: latestCommit, head: sha, git });
  // ADR 0130: 이 커밋의 tree에 든 운영 시험 기록이 푸는 잠금·훑기 문장은 보류 사유로 세지 않는다. 기록은 GitHub API가 아니라 tree에서
  // 읽으므로 그 마이그레이션이 어떤 커밋(병합 커밋의 충돌 해결 포함)으로 들어왔든 같은 답이 나온다. 적용은 그대로 migration Job의
  // 잠금 재시도(ADR 0091)가 한다.
  const migrationSafety = safety.safe
    ? safety
    : waiveProvenFindings({ safety, migrations: changes.migrations, recordOf: (folder) => committedRecord(git, sha, folder), now: Date.now() });
  for (const { folder, statementsMs } of migrationSafety.waived ?? []) {
    summary(`운영 시험 기록으로 보류하지 않음: ${folder} (문장 실행 ${statementsMs}ms, ${rehearsalPath(folder)})`);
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
  closeHolds(repository, composeReleasedNote({ tag: plan.tag, sha, runUrl }));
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

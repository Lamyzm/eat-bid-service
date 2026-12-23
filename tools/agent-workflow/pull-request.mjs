/** @module 책임: GitHub issue branch를 원격에 올리고 그 issue를 닫는 pull request를 열어 CI 초록에 자동 병합되게 하고 보드의 카드를 `리뷰`로 옮기는 절차를 소유한다. 기록 게이트(본문의 디자인 리뷰·컴포넌트 구조 리뷰·서버 구조 리뷰 절, 커밋된 운영 마이그레이션 시험 기록)는 원격에 닿기 전에 CI와 같은 판정으로 먼저 본다. */
import { spawnSync } from "node:child_process";

import { readFileSync } from "node:fs";

import { BOARD, moveIssueOnBoard } from "./board.mjs";
import { describeVerdict, judgeDesignReview } from "./design-review.mjs";
import { loadLedger } from "./design-sources.mjs";
import { describeProofVerdict, judgeMigrationProof } from "./migration-proof.mjs";
import { committedRecord } from "./migration-rehearsal.mjs";
import { appliesByOpenedTime } from "./review-record.mjs";
import { repositoryContext } from "./runtime.mjs";
import { serverStructureGate } from "./server-structure-review.mjs";
import { STRUCTURE_DIFF_ARGS } from "./structure-gate.mjs";
import { componentStructureGate } from "./structure-review.mjs";

const BASE_BRANCH = "main";

/** 본문의 구조 리뷰 절을 보는 게이트. 바꾼 경로에 따라 하나만 걸리기도 하고 둘 다 걸리기도 한다. */
export const STRUCTURE_GATES = [componentStructureGate, serverStructureGate];

// 일의 원천은 GitHub issue 하나다(ADR 0073). 가지 이름 `<type>/<N>-<slug>`의 N이 그 issue 번호이고,
// 커밋 메시지에 번호를 잊어도 가지 이름만으로 pull request가 issue에 닿는다.
const ISSUE_BRANCH = /^[a-z]+\/(\d+)-[a-z0-9][a-z0-9-]*$/u;

// Linear 시절에 뻗은 `eat-N-...` 가지는 병합될 때까지 열 수 있어야 한다. 그 번호는 GitHub issue가
// 아니므로 닫기 대상이 아니라 기록으로만 본문에 남긴다.
const LEGACY_LINEAR_BRANCH = /^eat-(\d+)-/iu;

/**
 * 가지 이름에서 일의 출처를 읽는다. GitHub issue 번호를 먼저 보고, 없으면 옛 Linear 식별자를 본다.
 * 둘 다 없으면 어느 일인지 모르는 가지라 pull request를 열지 않는다.
 */
export function issueFromBranch(branch) {
  const github = String(branch ?? "").match(ISSUE_BRANCH);
  if (github) return { kind: "github", number: Number.parseInt(github[1], 10) };
  const legacy = String(branch ?? "").match(LEGACY_LINEAR_BRANCH);
  if (legacy) return { kind: "linear", identifier: `EAT-${legacy[1]}` };
  return null;
}

/**
 * 실행 전에 무엇을 할지 먼저 계산한다. push·pull request 생성·자동 병합은 원격에 닿는 행위라,
 * 판정과 실행을 한 덩어리로 두면 어떤 조건에서 무엇이 일어나는지 테스트가 못 본다.
 *
 * `main`을 직접 올리는 경로는 여기에 없다. 병합은 pull request의 CI가 정한다(ADR 0050 결정 1).
 *
 * `structureReviews`는 이 PR에서 볼 구조 리뷰 게이트와 그 게이트가 읽을 diff다. 게이트가 병합되기 전에 연 PR의 본문을 고칠 때는 부르는 쪽이
 * 그 게이트를 뺀다. `autoMerge`를 끄면 자동 병합을 켜지 않는다 — 모든 세션에 닿는 변경처럼 사람이 먼저 볼 PR이다. 이미 켜 둔
 * 자동 병합을 끄지는 않는다.
 */
export function planPullRequest({
  branch,
  subject,
  changedPaths = [],
  extraBody = "",
  migrationProof = { ok: true },
  ledger = null,
  structureReviews = STRUCTURE_GATES.map((gate) => ({ gate, diff: null })),
  autoMerge = true,
}) {
  if (!branch || branch === BASE_BRANCH) {
    return { ok: false, message: `${BASE_BRANCH}에서는 pull request를 열 수 없습니다. issue branch로 옮기세요.` };
  }

  const issue = issueFromBranch(branch);
  if (!issue) {
    return {
      ok: false,
      message: `branch ${branch}에서 issue 번호를 읽을 수 없습니다. \`<type>/<issue 번호>-<slug>\` 모양(예: chore/216-remove-linear)으로 만드세요.`,
    };
  }
  if (!subject) {
    return { ok: false, message: `branch ${branch}에 커밋이 없습니다. 먼저 커밋하세요.` };
  }

  // `Closes #N`이 있어야 병합 때 GitHub이 issue를 닫는다. 따로 닫는 workflow를 두지 않는 이유다.
  // 변경 설명은 커밋 메시지가 이미 소유하므로 본문은 issue 연결과 병합 판정자만 말한다(AGENTS 21).
  const reference = issue.kind === "github" ? `Closes #${issue.number}` : `Linear 기록: ${issue.identifier}`;
  const body = [
    reference,
    "",
    ...(extraBody.trim() ? [extraBody.trim(), ""] : []),
    `${mergeNotice(autoMerge)} 병합 판정은 pull request의 \`변경 검증\` 하나가 합니다(ADR 0050).`,
  ].join("\n");

  // 화면을 바꾼 가지는 디자인 리뷰와 컴포넌트 구조 리뷰, 서버·dataplane을 바꾼 가지는 서버 구조 리뷰 기록 없이 원격에 닿지 않는다.
  // CI도 같은 함수로 다시 본다(design-review.mjs·structure-review.mjs·server-structure-review.mjs). 여기서 먼저 막는 이유는 push 뒤
  // CI에서야 알면 그동안 자동 병합 대기에 걸린 PR이 하나 더 생기기 때문이다. 여럿이 모자라면 한 번에 알려 본문을 두 번 고치지 않게 한다.
  const designReview = judgeDesignReview({ changedPaths, body, ledger });
  const missing = designReview.ok ? [] : [describeVerdict(designReview)];
  for (const { gate, diff } of structureReviews) {
    const verdict = gate.judge({ changedPaths, body, diff });
    if (!verdict.ok) missing.push(gate.describe(verdict));
  }
  if (missing.length > 0) {
    return {
      ok: false,
      message: `${missing.join("\n\n")}\n절을 담은 파일을 \`pnpm workflow:pr -- --body-file <경로>\`로 넘기세요.`,
    };
  }

  // 운영 시험이 필요한 마이그레이션은 커밋된 시험 기록 없이 원격에 닿지 않는다(ADR 0119 결정 3, ADR 0130). 판정은 부르는 쪽이
  // git으로 미리 낸다(`judgeMigrationProof`) — 이 함수는 원격에 닿는 일을 계획만 하는 순수 함수로 남긴다.
  if (!migrationProof.ok) return { ok: false, message: describeProofVerdict(migrationProof) };

  return {
    ok: true,
    issue,
    steps: [
      { label: "push", command: "git", args: ["push", "--set-upstream", "origin", branch] },
      {
        label: "create",
        command: "gh",
        args: ["pr", "create", "--base", BASE_BRANCH, "--head", branch, "--title", subject, "--body", body],
        skipWhenPullRequestExists: true,
      },
      // 이미 연 PR에 본문 파일을 다시 넘기면 본문을 바꾼다. 디자인 리뷰 절을 나중에 채우는 길이다.
      ...(extraBody.trim()
        ? [{ label: "edit-body", command: "gh", args: ["pr", "edit", branch, "--body", body], onlyWhenPullRequestExists: true }]
        : []),
      // 보드는 사용자 소유라 gh 로그인에 따라 못 바꿀 수 있다. PR은 이미 열렸으므로 실패해도 알리고 계속한다(ADR 0132).
      ...(issue.kind === "github" ? [{ label: "board", issue: issue.number, status: BOARD.status.review }] : []),
      ...(autoMerge ? [{ label: "auto-merge", command: "gh", args: ["pr", "merge", branch, "--auto", "--merge"] }] : []),
    ],
  };
}

const mergeNotice = (autoMerge) =>
  autoMerge ? "CI가 초록이면 자동으로 병합됩니다." : "자동 병합은 켜지 않았습니다. CI가 초록이어도 사람이 보고 병합합니다.";

/** 보드의 카드를 옮긴다. 보드 장애가 PR을 막지 않게, 실패는 손으로 옮길 자리와 함께 경고로만 남긴다. */
export async function moveCardOrWarn(step, { cwd, move = moveIssueOnBoard, warn = (message) => process.stderr.write(message) }) {
  try {
    await move({ issue: step.issue, status: step.status, cwd });
  } catch (error) {
    warn(`경고: issue #${step.issue}을 보드의 '${step.status}'로 옮기지 못했습니다. PR은 열렸으니 보드에서 직접 옮기세요. (${error.message.split("\n")[0]})\n`);
  }
}

function run(worktreeRoot, command, args, { capture = false } = {}) {
  // shell을 거치지 않고 인자 배열로만 실행한다. 제목과 본문에 사용자 문자열이 들어가므로 하나의 명령
  // 문자열로 합치면 인용 규칙이 다른 Windows에서 그대로 명령 주입 경로가 된다.
  const result = spawnSync(command, args, {
    cwd: worktreeRoot,
    encoding: "utf8",
    shell: false,
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
    windowsHide: true,
    // 큰 화면 PR의 diff가 기본 한도(1MB)를 넘는다.
    maxBuffer: 256 * 1024 * 1024,
  });
  if (result.error?.code === "ENOENT") {
    throw new Error(`${command}을(를) 찾을 수 없습니다. GitHub CLI가 설치돼 있어야 합니다.`);
  }
  if (result.error) throw result.error;
  return { status: result.status ?? 1, stdout: String(result.stdout ?? "").trim() };
}

/**
 * 가지 이름의 번호가 이 저장소의 issue가 아니면 멈출 이유를 말한다. 없는 번호나 PR 번호를 적은 `Closes #N`은 아무것도 닫지
 * 않는다. `gh issue view`는 PR 번호에도 답하므로 주소로 구분한다.
 */
export function issueProblem(number, { status, stdout }) {
  const next = "issue를 먼저 만들고 가지 이름에 그 번호를 적으세요.";
  if (status !== 0) return `issue #${number}을 GitHub에서 읽지 못했습니다. 없는 번호라면 ${next}`;
  return stdout.includes("/issues/") ? null : `#${number}은 issue가 아니라 pull request입니다. ${next}`;
}

function pullRequestExists(worktreeRoot, branch) {
  return run(worktreeRoot, "gh", ["pr", "view", branch, "--json", "url"], { capture: true }).status === 0;
}

/** 이 가지의 PR이 그 게이트의 구조 리뷰 절을 갖춰야 하는지 본다. 아직 PR이 없으면 이제 여는 것이라 갖춰야 한다. */
function structureReviewApplies(worktreeRoot, branch, { gatePullRequest }) {
  const opened = run(worktreeRoot, "gh", ["pr", "view", branch, "--json", "number,createdAt"], { capture: true });
  if (opened.status !== 0) return true;
  const { number, createdAt } = JSON.parse(opened.stdout);
  const gate = run(
    worktreeRoot,
    "gh",
    ["api", `repos/{owner}/{repo}/pulls/${gatePullRequest}`, "--jq", ".merged_at // empty"],
    { capture: true },
  );
  if (gate.status !== 0) throw new Error(`구조 리뷰 게이트 PR #${gatePullRequest}의 병합 시각을 GitHub에서 읽지 못했습니다.`);
  return appliesByOpenedTime({
    pullRequestNumber: number,
    createdAt,
    gateMergedAt: gate.stdout,
    gatePullRequest,
  });
}

/** 인자를 읽는다. 옵션을 잘못 적으면 자동 병합이 조용히 켜지므로, 모르는 인자는 원격에 닿기 전에 거절한다. */
export function optionsFromArgs(args) {
  const options = { bodyFile: null, autoMerge: true };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--") continue;
    if (argument === "--no-auto-merge") options.autoMerge = false;
    else if (argument === "--body-file") {
      options.bodyFile = args[(index += 1)];
      if (!options.bodyFile) throw new Error("--body-file 뒤에 파일 경로를 적으세요.");
    } else throw new Error(`모르는 인자입니다: ${argument}\n쓰는 법: pnpm workflow:pr -- [--body-file <경로>] [--no-auto-merge]`);
  }
  return options;
}

/** 계획을 실제로 실행한다. 실패한 단계에서 멈추고 그 단계의 exit code를 그대로 올린다. */
export async function runPullRequest({ cwd = process.cwd(), args = [] } = {}) {
  const { bodyFile, autoMerge } = optionsFromArgs(args);
  const repository = repositoryContext(cwd);
  const subject = run(repository.worktreeRoot, "git", ["log", "-1", "--format=%s"], { capture: true }).stdout;
  const extraBody = bodyFile ? readFileSync(bodyFile, "utf8") : "";
  // CI와 같은 기준(merge-base 대비)으로 바뀐 경로를 센다. origin/main이 낡았으면 merge-base가 더 옛날이라 범위가
  // 넓어질 뿐 좁아지지 않는다 — 막아야 할 화면 변경을 놓치는 쪽으로는 틀리지 않는다.
  const changedPaths = run(repository.worktreeRoot, "git", ["diff", "--name-only", `origin/${BASE_BRANCH}...HEAD`], {
    capture: true,
  })
    .stdout.split(/\r?\n/u)
    .filter(Boolean);

  // CI(migration-proof.mjs)는 base와 PR 병합 커밋 사이를 본다. 여기서는 merge-base와 HEAD 사이를 본다 — 새로 더한 마이그레이션은 같다.
  const git = (gitArgs) => {
    const result = run(repository.worktreeRoot, "git", gitArgs, { capture: true });
    if (result.status !== 0) throw new Error(`git ${gitArgs.slice(0, 3).join(" ")} 실패(exit ${result.status})`);
    return result.stdout;
  };
  // 파서(libpg-query)를 쓰는 범위 읽기는 여기서만 부른다. `cli.mjs`가 이 모듈을 정적으로 import하므로, 정적 import면 의존성
  // 설치 없이 도는 `workflow:argo-smoke`까지 깨진다(#858 첫 CI).
  const { judgeMigrationRange } = await import("./migration-range.mjs");
  const { changes, safety } = await judgeMigrationRange({ base: git(["merge-base", `origin/${BASE_BRANCH}`, "HEAD"]).trim(), head: "HEAD", git });
  // 기록은 커밋된 것만 센다 — CI도 PR 병합 커밋의 tree에서 읽는다. 작업 폴더에만 있는 기록으로 통과시키면 CI에서야 막힌다.
  const migrationProof = judgeMigrationProof({
    safety,
    migrations: changes.migrations,
    recordOf: (folder) => committedRecord(git, "HEAD", folder),
    now: Date.now(),
  });
  if (migrationProof.applies && migrationProof.ok) process.stdout.write(`${describeProofVerdict(migrationProof)}\n`);

  // 기준 시안 링크는 이 가지의 장부와 대조한다. CI도 PR 병합 커밋의 장부를 읽으므로 같은 판정이 된다.
  const ledger = loadLedger(repository.worktreeRoot);
  const structureReviews = STRUCTURE_GATES.filter(
    (gate) =>
      changedPaths.some(gate.isReviewedPath) && structureReviewApplies(repository.worktreeRoot, repository.branch, gate),
  ).map((gate) => ({ gate, diff: git([...STRUCTURE_DIFF_ARGS, `origin/${BASE_BRANCH}...HEAD`, ...gate.diffPaths]) }));
  const plan = planPullRequest({
    branch: repository.branch,
    subject,
    changedPaths,
    extraBody,
    migrationProof,
    ledger,
    structureReviews,
    autoMerge,
  });
  if (!plan.ok) throw new Error(plan.message);
  if (plan.issue.kind === "github") {
    const { number } = plan.issue;
    const problem = issueProblem(number, run(repository.worktreeRoot, "gh", ["issue", "view", String(number), "--json", "url", "--jq", ".url"], { capture: true }));
    if (problem) throw new Error(problem);
  }

  const exists = () => pullRequestExists(repository.worktreeRoot, repository.branch);
  for (const step of plan.steps) {
    if (step.skipWhenPullRequestExists && exists()) {
      process.stdout.write(`${repository.branch}의 pull request가 이미 있어 생성은 건너뜁니다.\n`);
      continue;
    }
    if (step.onlyWhenPullRequestExists && !exists()) continue;
    if (step.label === "board") {
      await moveCardOrWarn(step, { cwd: repository.worktreeRoot });
      continue;
    }
    const { status } = run(repository.worktreeRoot, step.command, step.args);
    if (status !== 0) throw new Error(`${step.label} 단계가 실패했습니다(exit ${status}).`);
  }

  const url = run(repository.worktreeRoot, "gh", ["pr", "view", repository.branch, "--json", "url", "--jq", ".url"], { capture: true });
  process.stdout.write(`${url.stdout || repository.branch}\n${mergeNotice(autoMerge)}\n`);
}

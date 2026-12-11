/** @module 책임: pull request가 열린 GitHub issue 하나에 이어졌는지(가지 `<type>/<N>-<slug>`, issue #N이 열려 있음, 본문 `Closes #N`) 판정해 `pnpm workflow:pr`을 건너뛴 PR도 CI에서 같은 규칙으로 막는다. */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { appliesByOpenedTime } from "./design-review.mjs";
import { issueFromBranch } from "./pull-request.mjs";

/** 이 검사를 들여온 pull request 번호다. 그 병합 전에 연 PR은 건너뛴다(design-review.mjs와 같은 적용 시점 규칙). */
export const GATE_PULL_REQUEST = 849;

/**
 * issue 없이 열리는 것이 정상인 가지다. 의존성 갱신은 봇이 열고, 사람이 그 issue를 만들지 않는다.
 * 사람이 쓰는 가지에 예외를 더하지 않는다 — 예외가 늘면 "issue 없는 일"이 다시 생긴다(ADR 0119).
 */
const EXEMPT_BRANCHES = [/^dependabot\//u];

/**
 * 판정한다. `issue`는 GitHub에서 읽은 #N이고, 없으면 null이다.
 * 커밋 메시지의 `#N`은 보지 않는다 — 가지 이름이 번호를 든다(ADR 0073 결정 2를 0119가 이어받음).
 */
export function judgeIssueLink({ branch, body, issue }) {
  if (EXEMPT_BRANCHES.some((pattern) => pattern.test(branch))) return { ok: true, applies: false, problems: [] };
  const parsed = issueFromBranch(branch);
  const problems = [];
  if (!parsed || parsed.kind !== "github") {
    problems.push(`가지 \`${branch}\`에 GitHub issue 번호가 없습니다. \`<type>/<N>-<slug>\` 꼴로 만드세요(pnpm work:start).`);
    return { ok: false, applies: true, problems };
  }
  const { number } = parsed;
  if (!issue) problems.push(`#${number} issue를 찾을 수 없습니다.`);
  else if (issue.isPullRequest) problems.push(`#${number}은 issue가 아니라 pull request입니다.`);
  else if (issue.state !== "open") problems.push(`#${number} issue가 이미 닫혀 있습니다. 일을 다시 열거나 새 issue로 가지를 만드세요.`);
  if (!new RegExp(`^\\s*(close[sd]?|fix(e[sd])?|resolve[sd]?) #${number}\\b`, "imu").test(String(body ?? ""))) {
    problems.push(`본문에 \`Closes #${number}\` 줄이 없습니다. \`pnpm workflow:pr\`이 넣습니다.`);
  }
  return { ok: problems.length === 0, applies: true, number, problems };
}

function gh(args) {
  const result = spawnSync("gh", args, { encoding: "utf8", shell: false, windowsHide: true });
  return { status: result.status ?? 1, stdout: String(result.stdout ?? "").trim() };
}

/** CI 진입점. 본문은 이벤트 payload가 아니라 지금 GitHub에서 읽어, 본문을 고친 뒤 실패한 job만 다시 돌리면 되게 한다. */
function main() {
  if (process.env.GITHUB_EVENT_NAME !== "pull_request") {
    process.stdout.write("pull request 회차가 아니라 issue 연결을 보지 않습니다.\n");
    return;
  }
  const repository = process.env.GITHUB_REPOSITORY;
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  const pull = event.pull_request;
  const gateMergedAt = gh(["api", `repos/${repository}/pulls/${GATE_PULL_REQUEST}`, "--jq", ".merged_at // empty"]).stdout;
  if (!appliesByOpenedTime({ pullRequestNumber: pull.number, createdAt: pull.created_at, gateMergedAt, gatePullRequest: GATE_PULL_REQUEST })) {
    process.stdout.write(`#${pull.number}은 issue 연결 검사(#${GATE_PULL_REQUEST}) 병합 전에 열린 PR이라 건너뜁니다.\n`);
    return;
  }
  const branch = pull.head.ref;
  const body = gh(["api", `repos/${repository}/pulls/${pull.number}`, "--jq", ".body // empty"]).stdout;
  const parsed = issueFromBranch(branch);
  let issue = null;
  if (parsed?.kind === "github") {
    const read = gh(["api", `repos/${repository}/issues/${parsed.number}`, "--jq", "{state, isPullRequest: (.pull_request != null)}"]);
    if (read.status === 0 && read.stdout) issue = JSON.parse(read.stdout);
  }
  const verdict = judgeIssueLink({ branch, body, issue });
  if (!verdict.applies) {
    process.stdout.write(`가지 ${branch}은 issue 연결 검사 대상이 아닙니다.\n`);
    return;
  }
  if (verdict.ok) {
    process.stdout.write(`#${verdict.number} issue에 이어졌습니다.\n`);
    return;
  }
  process.stdout.write(`${verdict.problems.map((problem) => `- ${problem}`).join("\n")}\n`);
  process.stdout.write(`고친 뒤 실패한 job만 다시 돌리세요: gh run rerun ${process.env.GITHUB_RUN_ID ?? "<run id>"} --failed\n`);
  process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();

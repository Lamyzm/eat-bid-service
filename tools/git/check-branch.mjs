/** @module 책임: 커밋 직전에 지금 가지가 GitHub issue 번호를 든 `<type>/<N>-<slug>` 꼴인지 판정해, issue 없이 시작한 일이 저장소에 아무것도 남기지 못하게 한다. */
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

import { issueFromBranch } from "../agent-workflow/pull-request.mjs";

/**
 * 커밋을 받을지 판정한다. 네트워크를 쓰지 않고 가지 이름만 본다 — issue가 보드에 있는지는 issue를 만드는 쪽
 * (`pnpm work:start`, 보드 Auto-add)이 맡고, 여기서 GitHub을 부르면 커밋마다 느려지고 오프라인에서 막힌다(ADR 0119).
 *
 * - 가지 이름이 없으면(detached HEAD) 받는다. rebase·cherry-pick·bisect가 이 상태로 커밋하며, 그 커밋은 이미
 *   어느 가지의 일이다.
 * - CI는 받는다. 릴리스 레인이 `deploy/*`에 digest 커밋을 만들고, CI의 PR 판정은 `issue-link` job이 따로 한다.
 */
export function judgeBranch({ branch, ci = false }) {
  if (ci) return { ok: true, reason: "ci" };
  const name = String(branch ?? "").trim();
  if (!name) return { ok: true, reason: "detached" };
  if (issueFromBranch(name)) return { ok: true, reason: "issue-branch" };
  return {
    ok: false,
    message: [
      `가지 \`${name}\`에는 GitHub issue 번호가 없어 커밋하지 않습니다(ADR 0119, AGENTS 20).`,
      "일을 시작할 때 issue를 만들고 보드에 올린 뒤 그 번호로 가지를 만드세요:",
      '  pnpm work:start "할 일 제목"        # 새 issue + 보드 진행 중 + 가지',
      "  pnpm work:start 123                 # 이미 있는 issue #123으로 가지",
      "이미 issue가 있으면 가지 이름만 바꿔도 됩니다: git branch -m <type>/<N>-<slug>",
    ].join("\n"),
  };
}

function currentBranch() {
  try {
    return execFileSync("git", ["branch", "--show-current"], { encoding: "utf8", windowsHide: true }).trim();
  } catch {
    // git을 못 부르면 판정할 근거가 없다. 막으면 hook 고장이 모든 커밋을 멈추므로 받고, CI `issue-link`가 다시 본다.
    return "";
  }
}

function main() {
  const verdict = judgeBranch({ branch: currentBranch(), ci: process.env.CI === "true" });
  if (!verdict.ok) {
    process.stderr.write(`${verdict.message}\n`);
    process.exitCode = 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();

/** @module 책임: 일을 시작하는 명령 하나(`pnpm work:start`)로 GitHub issue·보드 '진행 중'·`<type>/<N>-<slug>` 가지를 함께 만들어 보드에 없는 일이 생기지 않게 한다. */
import { execFileSync, spawnSync } from "node:child_process";

import { BOARD, ensureOnBoard } from "./board.mjs";
import { issueFromBranch } from "./pull-request.mjs";

const TYPES = ["feat", "fix", "docs", "chore", "refactor", "test", "perf", "ci", "build"];
const USAGE = [
  '쓰는 법: pnpm work:start <type>/<slug> "issue 제목" [--owner "맡은 곳"] [--body-file 경로]',
  "        pnpm work:start <type>/<slug> <이미 있는 issue 번호> [--owner \"맡은 곳\"]",
  `  type: ${TYPES.join(" | ")} · slug: 영문 소문자·숫자·-`,
  `  맡은 곳: ${Object.keys(BOARD.owners).join(", ")}`,
].join("\n");

function option(args, name) {
  const index = args.indexOf(name);
  if (index === -1) return null;
  const value = args[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`${name} 뒤에 값을 적으세요.\n${USAGE}`);
  return value;
}

/**
 * 인자를 읽어 무엇을 만들지 정한다. 실행과 판정을 가르는 이유는 pull-request.mjs와 같다.
 * 두 번째 인자가 숫자면 이미 있는 issue로 가지만 만들고, 글이면 그 제목으로 issue를 새로 만든다.
 */
export function planWorkStart(args) {
  const positional = [];
  for (let index = 0; index < args.length; index += 1) {
    if (args[index].startsWith("--")) index += 1;
    else positional.push(args[index]);
  }
  const [lane, target] = positional;
  const match = String(lane ?? "").match(/^([a-z]+)\/([a-z0-9][a-z0-9-]*)$/u);
  if (!match || !TYPES.includes(match[1]) || !target) return { ok: false, message: USAGE };
  const owner = option(args, "--owner");
  if (owner && !BOARD.owners[owner]) return { ok: false, message: `맡은 곳 "${owner}"은 보드에 없습니다.\n${USAGE}` };
  const existing = /^\d+$/u.test(target) ? Number.parseInt(target, 10) : null;
  return {
    ok: true,
    type: match[1],
    slug: match[2],
    existing,
    title: existing ? null : target,
    bodyFile: option(args, "--body-file"),
    owner,
    branchFor: (number) => `${match[1]}/${number}-${match[2]}`,
  };
}

/**
 * 가지를 어떻게 만들지 정한다. 지금 가지에 issue 번호가 없으면(세션이 만든 `claude/...` 같은 가지) 그 가지의 이름만 바꿔
 * 이미 한 일을 잃지 않는다. 지금 가지가 다른 issue의 일이면 그 일을 건드리지 않게 `origin/main`에서 새 가지를 낸다.
 */
export function branchCommand({ current, next }) {
  // main은 모든 worktree가 기대는 이름이라 바꾸지 않는다.
  if (current && current !== "main" && !issueFromBranch(current)) return ["branch", "-m", next];
  return ["switch", "-c", next, "origin/main"];
}

function run(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8", shell: false, windowsHide: true });
  if (result.status !== 0) throw new Error(`${command} ${args.slice(0, 2).join(" ")} 실패: ${String(result.stderr).trim()}`);
  return String(result.stdout).trim();
}

export function runWorkStart({ args = [] } = {}) {
  const plan = planWorkStart(args);
  if (!plan.ok) throw new Error(plan.message);

  let number = plan.existing;
  if (!number) {
    const createArgs = ["issue", "create", "-R", BOARD.repository, "--title", plan.title];
    createArgs.push(...(plan.bodyFile ? ["--body-file", plan.bodyFile] : ["--body", "범위·인수 기준은 이 issue에 적는다(ADR 0073·0119)."]));
    const url = run("gh", createArgs);
    number = Number.parseInt(url.split("/").at(-1), 10);
    if (!Number.isInteger(number)) throw new Error(`issue 번호를 읽지 못했습니다: ${url}`);
  }

  ensureOnBoard({ number, status: "doing", owner: plan.owner ?? undefined });

  const next = plan.branchFor(number);
  const current = execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim();
  if (current !== next) {
    const command = branchCommand({ current, next });
    // 새 가지를 낼 때만 main을 받아 온다. 이름만 바꾸는 길은 지금 커밋을 그대로 둔다.
    if (command[0] === "switch") run("git", ["fetch", "--quiet", "origin", "main"]);
    run("git", command);
  }
  process.stdout.write(`issue #${number} · 보드 진행 중 · 가지 ${next}\nhttps://github.com/${BOARD.repository}/issues/${number}\n`);
}

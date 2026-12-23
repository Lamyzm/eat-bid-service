/**
 * @module 책임: 끝난 세션이 이 컴퓨터에 남긴 프로세스와 컨테이너를 한 번에 찾아 보여 주거나 치우는 명령(`pnpm dev:reap`)이다(#1283).
 * 무엇을 끌지는 session-processes.mjs와 reap.mjs가 정하고, 여기서는 읽기·적용·기록의 순서만 맡는다.
 *
 * 기본은 목록만 보여 준다. 세션 시작·종료 hook만 `--apply`로 부른다. 무엇을 껐는지는 나중에 물을 수 있게 기록으로 남긴다.
 */
import { execFile, spawn } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { locateRepository } from "../agent-workflow/runtime.mjs";
import { processExists, readProcessTable } from "./process-table.mjs";
import { normalizePath, reapAbandonedDevContainers, reapAbandonedTestContainers, registeredWorktrees } from "./reap.mjs";
import { judgeSessionProcesses, stopOrder, stopProcesses } from "./session-processes.mjs";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
const run = promisify(execFile);

/** 세션이 끝난 뒤 그 프로세스가 사라지기를 기다리는 한도다. 넘으면 다음 세션의 시작이 치운다. */
const OWNER_EXIT_WAIT_MS = 60_000;
/** 앱을 켜면 세션 여럿이 함께 시작한다. 이 안에 누가 이미 훑었으면 다시 훑지 않는다. */
const SWEEP_INTERVAL_MS = 60_000;
const LOG_LINES = 200;

/**
 * 살아 있는 Claude 세션의 ID다. 못 읽으면 null이고, 그때는 아무것도 끄지 않는다. 데스크톱 앱이 쓰는 실행 파일은 PATH의
 * `claude`와 다를 수 있어 앱이 알려 준 자리를 먼저 쓴다.
 */
export async function readLiveSessions({ env = process.env, timeout = 10_000 } = {}) {
  const attempts = [
    ...(env.CLAUDE_CODE_EXECPATH ? [() => run(env.CLAUDE_CODE_EXECPATH, ["agents", "--json"], { timeout, windowsHide: true })] : []),
    () => run("claude agents --json", { timeout, windowsHide: true, shell: true }),
  ];
  for (const attempt of attempts) {
    try {
      const sessions = JSON.parse((await attempt()).stdout);
      if (Array.isArray(sessions)) return new Set(sessions.map(({ sessionId }) => sessionId).filter(Boolean));
    } catch {
      // 다음 방법을 써 본다.
    }
  }
  return null;
}

/** 프로세스 표와 세션 목록을 함께 읽어 판정까지 낸다. 세션 시작 현황도 이 결과로 켜져 있는 서버를 말한다. */
export async function surveyProcesses({ timeout } = {}) {
  const [rows, liveSessions] = await Promise.all([readProcessTable({ timeout }), readLiveSessions({ timeout })]);
  const { commonDirectory } = locateRepository(repoRoot);
  const verdicts = judgeSessionProcesses(rows, {
    main: normalizePath(path.dirname(commonDirectory)),
    worktrees: registeredWorktrees(repoRoot),
    liveSessions,
  });
  return { rows, verdicts };
}

const stateFile = (name) => path.join(locateRepository(repoRoot).commonDirectory, "eatbid", name);

function record(lines) {
  const file = stateFile("reap.log");
  mkdirSync(path.dirname(file), { recursive: true });
  appendFileSync(file, lines.map((line) => `${new Date().toISOString()} ${line}\n`).join(""));
  const kept = readFileSync(file, "utf8").split("\n").slice(-LOG_LINES - 1);
  writeFileSync(file, kept.join("\n"));
}

function sweptRecently() {
  const file = stateFile("reap.last");
  try {
    if (Date.now() - statSync(file).mtimeMs < SWEEP_INTERVAL_MS) return true;
  } catch {
    // 처음 훑는다.
  }
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, "");
  return false;
}

async function waitForExit(pid) {
  const deadline = Date.now() + OWNER_EXIT_WAIT_MS;
  while (processExists(pid)) {
    if (Date.now() >= deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return true;
}

/**
 * 정리를 분리된 프로세스에 맡기고 바로 돌아온다. SessionEnd hook에 주어지는 시간은 1.5초뿐이고, 끝나는 세션의 프로세스가
 * 사라진 뒤에야 주인이 죽었다고 말할 수 있다. 작업 폴더를 worktree로 두면 그 폴더를 지우지 못하게 붙들므로 메인 checkout에서 돈다.
 */
export function startSweepWorker({ afterExit } = {}) {
  const { CLAUDE_PID: _owner, ...env } = process.env;
  const args = [fileURLToPath(import.meta.url), "--from-hook", "--apply", ...(afterExit ? ["--after-exit", String(afterExit)] : [])];
  const cwd = path.dirname(locateRepository(repoRoot).commonDirectory);
  spawn(process.execPath, args, { cwd, env, detached: true, stdio: "ignore", windowsHide: true }).unref();
}

const describeRow = (row) => `PID ${row.pid} ${row.name} ${(row.commandLine ?? "").replace(/\s+/gu, " ").slice(0, 110)}`;

/** 남은 것을 찾아 `apply`면 치운다. `say`로 한 줄씩 말한다. */
export async function sweep({ apply, say }) {
  const { rows, verdicts } = await surveyProcesses();
  const order = stopOrder(rows, verdicts);
  const reasonOf = new Map(verdicts.map(({ row, kind, reason }) => [row, `${kind}, ${reason}`]));
  const line = (row) => `${describeRow(row)} — ${reasonOf.get(row) ?? "끌 프로세스가 띄운 도우미"}`;
  if (apply) {
    const { stopped, skipped } = await stopProcesses(order, { readTable: readProcessTable });
    for (const row of stopped) say(`[reap] 껐습니다: ${line(row)}`);
    for (const row of skipped) say(`[reap] 그새 바뀌어 두었습니다: ${line(row)}`);
  } else {
    for (const row of order) say(`[reap] 끌 예정입니다: ${line(row)}`);
  }
  for (const { row, kind, action, reason } of verdicts) if (action === "keep") say(`[reap] 남김: ${describeRow(row)} — ${kind}, ${reason}`);

  const startedAt = new Map(rows.map((row) => [row.pid, row.startedAt]));
  try {
    reapAbandonedTestContainers((pid) => startedAt.get(pid), { say, apply });
    reapAbandonedDevContainers(repoRoot, { say, apply });
  } catch (error) {
    say(`[reap] 컨테이너는 보지 못했습니다: ${error.message}`);
  }
}

async function main(args) {
  const apply = args.includes("--apply");
  const unknown = args.filter((argument, index) => !["--", "--apply", "--from-hook", "--after-exit"].includes(argument) && args[index - 1] !== "--after-exit");
  if (unknown.length > 0) throw new Error("쓰는 법: pnpm dev:reap [--apply]  (기본은 목록만 보여 줍니다)");
  if (!args.includes("--from-hook")) return sweep({ apply, say: (message) => process.stdout.write(`${message}\n`) });

  // hook이 띄운 작업자다. 화면이 없으므로 한 일만 기록한다.
  os.setPriority(os.constants.priority.PRIORITY_LOW);
  const endingPid = Number(args[args.indexOf("--after-exit") + 1]);
  if (args.includes("--after-exit")) {
    if (!Number.isInteger(endingPid) || !(await waitForExit(endingPid))) return undefined;
  } else if (sweptRecently()) return undefined;
  const lines = [];
  await sweep({ apply, say: (message) => { if (!message.includes("남김:")) lines.push(message); } });
  if (lines.length > 0) record(lines);
  return undefined;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`[reap] ${error.message}\n`);
    process.exitCode = 1;
  });
}

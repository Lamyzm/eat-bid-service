/** @module 책임: hook이 맡긴 일을 세션과 분리된 작업자로 띄우고 바로 돌아온다. hook에 주어지는 시간은 짧아 결과를 기다리지 않는다(#1283). */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { locateRepository } from "../agent-workflow/runtime.mjs";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));

/**
 * 이 checkout의 script(저장소 상대 경로)를 분리해 띄운다. worktree에서 돌면 그 폴더를 지우지 못하게 막으므로 메인 checkout에서
 * 돌리고, 띄운 세션의 표시를 지워 정리 대상과 섞이지 않게 한다.
 */
export function runDetached(script, args = []) {
  const { CLAUDE_PID: _owner, ...env } = process.env;
  const cwd = path.dirname(locateRepository(repoRoot).commonDirectory);
  spawn(process.execPath, [path.join(repoRoot, script), ...args], { cwd, env, detached: true, stdio: "ignore", windowsHide: true }).unref();
}

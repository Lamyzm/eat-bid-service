import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";

import { processExists, readProcessTable } from "./process-table.mjs";
import { normalizePath } from "./reap.mjs";
import { checkoutOf, judgeSessionProcesses, processKind, stopOrder, stopProcesses } from "./session-processes.mjs";

const posix = (text) => (process.platform === "win32" ? `f:${text}` : text);
const MAIN = posix("/repo");
const LIVE_TREE = `${MAIN}/.claude/worktrees/1-live`;
const GONE_TREE = `${MAIN}/.claude/worktrees/2-gone`;
const DEAD_SESSION = 900;

let nextPid = 1000;
const row = (overrides) => ({
  pid: (nextPid += 1), parentPid: 0, name: "bun", startedAt: 5_000, commandLine: "bun --watch e2e/support/auction-contract-fixture-server.ts",
  executablePath: null, cwd: `${LIVE_TREE}/apps/web`, environmentRead: true, sessionId: "끝난-세션", claudePid: DEAD_SESSION, ...overrides,
});
const claude = (pid, startedAt = 1_000) => row({ pid, name: "claude", commandLine: "claude", cwd: LIVE_TREE, startedAt, claudePid: null, sessionId: null });

const judge = (rows, overrides) =>
  judgeSessionProcesses(rows, { main: MAIN, worktrees: new Set([MAIN, LIVE_TREE]), liveSessions: new Set(["산-세션"]), selfPid: -1, ...overrides });
const actionOf = (target, others = [], overrides) => judge([target, ...others], overrides).find((verdict) => verdict.row === target)?.action ?? "목록에 없음";

describe("끌 프로세스 고르기", () => {
  test("끝난 세션이 worktree에서 띄운 서버와 시험 브라우저를 고른다", () => {
    assert.equal(actionOf(row()), "stop");
    assert.equal(actionOf(row({ name: "node.exe", commandLine: "node F:/repo/node_modules/next/dist/bin/next dev --port 3101" })), "stop");
    assert.equal(actionOf(row({ name: "chrome-headless-shell.exe", commandLine: "x", executablePath: "C:\\ms-playwright\\chromium\\chrome-headless-shell.exe" })), "stop");
  });

  test("띄운 세션이 살아 있으면 남기고, 그 PID가 나중에 재사용된 번호면 끝난 것으로 본다", () => {
    assert.equal(actionOf(row(), [claude(DEAD_SESSION)]), "keep");
    assert.equal(actionOf(row(), [claude(DEAD_SESSION, 90_000)]), "stop");
  });

  test("같은 세션을 이어 열어 PID만 바뀌었으면 남긴다", () => {
    assert.equal(actionOf(row({ sessionId: "산-세션" })), "keep");
  });

  test("살아 있는 세션 목록을 읽지 못하면 아무것도 고르지 않는다", () => {
    assert.equal(actionOf(row(), [], { liveSessions: null }), "keep");
    const unmarked = row({ claudePid: null, sessionId: null, cwd: `${GONE_TREE}/apps/web` });
    assert.equal(actionOf(unmarked, [], { liveSessions: null }), "keep", "표시가 없고 worktree가 사라진 것도 남긴다");
  });

  test("환경 변수를 읽지 못한 것은 표시가 없는 것과 달리 worktree가 사라졌어도 남긴다", () => {
    assert.equal(actionOf(row({ environmentRead: false, claudePid: null, sessionId: null, cwd: `${GONE_TREE}/apps/web` })), "keep");
  });

  test("부모의 생성 시각을 읽지 못해 누구 아래에서 도는지 모르면 남긴다", () => {
    const parent = row({ name: "bash.exe", commandLine: 'bash.exe -c "pnpm dev"' });
    const hidden = row({ name: "Code.exe", commandLine: "Code.exe", startedAt: null });
    assert.equal(actionOf(row({ parentPid: hidden.pid }), [hidden]), "keep");
    assert.equal(actionOf(row({ parentPid: parent.pid }), [{ ...parent, parentPid: hidden.pid }, hidden]), "keep", "중간의 셸 위가 가려진 때");
    assert.equal(actionOf(row({ parentPid: 4_194_305 })), "stop", "부모가 이미 끝난 것은 아는 것이다");
  });

  test("세션이 띄운 표시가 없으면 남기고, 그 worktree가 사라졌을 때만 고른다", () => {
    const unmarked = { claudePid: null, sessionId: null };
    assert.equal(actionOf(row(unmarked)), "keep");
    assert.equal(actionOf(row({ ...unmarked, cwd: MAIN })), "keep");
    assert.equal(actionOf(row({ ...unmarked, cwd: `${GONE_TREE}/apps/web` })), "stop");
  });

  test("다른 저장소와 작업 폴더를 모르는 프로세스는 목록에도 넣지 않는다", () => {
    assert.equal(actionOf(row({ cwd: posix("/other/apps/web") })), "목록에 없음");
    assert.equal(actionOf(row({ cwd: posix("/repo-copy") })), "목록에 없음");
    assert.equal(actionOf(row({ cwd: null })), "목록에 없음");
  });

  test("서버가 아닌 오래 도는 계산·단위 시험·셸은 목록에 넣지 않는다", () => {
    assert.equal(actionOf(row({ name: "python", commandLine: "python train.py" })), "목록에 없음");
    assert.equal(actionOf(row({ commandLine: "bun test src/a.test.ts" })), "목록에 없음");
    assert.equal(actionOf(row({ name: "bash", commandLine: 'bash -c "pnpm exec next dev"' })), "목록에 없음");
  });

  test("편집기나 사람이 앉아 있는 셸 아래의 서버는 세션 표시를 물려받았어도 남긴다", () => {
    const editor = row({ name: "Code.exe", commandLine: "Code.exe", claudePid: DEAD_SESSION });
    assert.equal(actionOf(row({ parentPid: editor.pid }), [editor]), "keep");
    for (const commandLine of ['"C:\\Git\\bin\\bash.exe" --login -i', "powershell.exe -NoExit -Command x", "cmd.exe /k"]) {
      const shell = row({ name: commandLine.includes("bash") ? "bash.exe" : commandLine.split(" ")[0], commandLine });
      assert.equal(actionOf(row({ parentPid: shell.pid }), [shell]), "keep", commandLine);
    }
    const oneShot = row({ name: "bash.exe", commandLine: 'bash.exe -c "pnpm dev"' });
    assert.equal(actionOf(row({ parentPid: oneShot.pid }), [oneShot]), "stop");
  });

  test("정리하는 자신과 그 조상은 고르지 않는다", () => {
    const parent = row();
    const self = row({ parentPid: parent.pid });
    assert.deepEqual(judge([parent, self], { selfPid: self.pid }), []);
  });
});

test("작업 폴더로 등록된 worktree·사라진 worktree·메인 checkout을 구분한다", () => {
  const scope = { main: MAIN, worktrees: new Set([MAIN, LIVE_TREE]) };
  assert.deepEqual(checkoutOf(`${LIVE_TREE}/apps/web`, scope), { root: LIVE_TREE, registered: true });
  assert.deepEqual(checkoutOf(`${GONE_TREE}/apps/web`, scope), { root: GONE_TREE, registered: false });
  assert.deepEqual(checkoutOf(`${MAIN}/apps/web`, scope), { root: MAIN, registered: true });
  assert.equal(checkoutOf(posix("/elsewhere"), scope), null);
});

test("개발에 쓰는 명령만 종류를 말한다", () => {
  const kind = (name, commandLine, executablePath = null) => processKind({ name, commandLine, executablePath });
  assert.equal(kind("pnpm.exe", "pnpm --filter @eatbid/web dev"), "개발 서버");
  assert.equal(kind("node", "node --watch --enable-source-maps dist/main.js"), "개발 서버");
  assert.equal(kind("node", "node /r/node_modules/next/dist/server/lib/start-server.js"), "개발 서버");
  assert.equal(kind("node", "node /r/node_modules/playwright/cli.js test a.spec.ts"), "시험 브라우저");
  assert.equal(kind("chrome.exe", "chrome.exe --type=renderer", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"), null);
  assert.equal(kind("node", "node tools/dev/leftovers.mjs --apply"), null);
  assert.equal(kind("node", "node some-mcp-server.js"), null);
  assert.equal(kind("Code.exe", "Code.exe next dev"), null);
});

describe("끄는 순서", () => {
  test("부모부터 끄고, 남기기로 한 것과 사용자 브라우저는 자식이어도 두고 내려간다", () => {
    const root = row();
    const child = row({ parentPid: root.pid, commandLine: "node worker.js", name: "node" });
    const grandchild = row({ parentPid: child.pid });
    const userChrome = row({ parentPid: root.pid, name: "chrome.exe", commandLine: "chrome.exe http://localhost:3000", cwd: null });
    const kept = row({ parentPid: root.pid });
    const underKept = row({ parentPid: kept.pid, name: "node", commandLine: "node x.js" });
    const rows = [grandchild, underKept, kept, userChrome, child, root];
    const verdicts = [{ row: grandchild, action: "stop" }, { row: root, action: "stop" }, { row: kept, action: "keep" }];
    assert.deepEqual(stopOrder(rows, verdicts), [root, child, grandchild]);
  });

  test("끄기 직전에 다시 읽어 생성 시각이 달라진 PID는 두고 간다", async () => {
    const same = row();
    const reused = row();
    const gone = row();
    const killed = [];
    const result = await stopProcesses([same, reused, gone], {
      readTable: async () => (killed.length > 0 ? [] : [same, { ...reused, startedAt: reused.startedAt + 60_000 }]),
      kill: (pid) => killed.push(pid),
      grace: 0,
    });
    assert.deepEqual(killed, [same.pid]);
    assert.deepEqual(result, { stopped: [same], skipped: [reused, gone] });
  });
});

describe("실제 프로세스로 끄기", { skip: process.platform === "darwin" }, () => {
  const root = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), "eatbid-reap-")));
  const folder = path.join(root, "apps/web");
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, "helper.mjs"), "setInterval(() => {}, 1000);");
  writeFileSync(path.join(folder, "fake-fixture-server.ts"), `
    import { spawn } from "node:child_process";
    const helper = spawn(process.execPath, ["helper.mjs"], { stdio: "ignore" });
    console.log(JSON.stringify([process.pid, helper.pid]));
    setInterval(() => {}, 1000);`);
  // 세션의 셸처럼 서버를 띄우고 먼저 끝난다. 부모 사슬이 끊겨 이 시험을 돌리는 세션의 자식으로 보이지 않는다.
  writeFileSync(path.join(folder, "launch.mjs"), `
    import { spawn } from "node:child_process";
    const server = spawn(process.execPath, ["fake-fixture-server.ts"], { stdio: ["ignore", "pipe", "ignore"], detached: true, windowsHide: true });
    server.stdout.once("data", (text) => { process.stdout.write(text); process.exit(0); });`);

  const pids = [];
  const launch = (marker) => new Promise((resolve, reject) => {
    const env = { ...process.env, ...marker };
    for (const key of ["CLAUDE_PID", "CLAUDE_CODE_SESSION_ID"]) if (!marker[key]) delete env[key];
    const launcher = spawn(process.execPath, ["launch.mjs"], { cwd: folder, env, stdio: ["ignore", "pipe", "inherit"], windowsHide: true });
    launcher.once("error", reject);
    let text = "";
    launcher.stdout.on("data", (chunk) => { text += chunk; });
    launcher.once("close", () => {
      const started = JSON.parse(text);
      pids.push(...started);
      resolve(started);
    });
  });
  after(async () => {
    for (const pid of pids) if (processExists(pid)) process.kill(pid, "SIGKILL");
    await new Promise((resolve) => setTimeout(resolve, 200));
    rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  });

  test("끝난 세션의 서버와 도우미만 끄고, 산 세션의 것과 표시 없는 것은 그대로 둔다", async () => {
    const [orphan, owned, unmarked] = await Promise.all([
      launch({ CLAUDE_PID: "4194305", CLAUDE_CODE_SESSION_ID: "끝난-세션" }),
      launch({ CLAUDE_PID: String(process.pid), CLAUDE_CODE_SESSION_ID: "이-시험" }),
      launch({}),
    ]);
    const main = normalizePath(root);
    const rows = await readProcessTable();
    const verdicts = judgeSessionProcesses(rows, { main, worktrees: new Set([main]), liveSessions: new Set() });
    const actions = new Map(verdicts.map(({ row: { pid }, action }) => [pid, action]));
    assert.deepEqual([orphan, owned, unmarked].map(([server]) => actions.get(server)), ["stop", "keep", "keep"]);

    const order = stopOrder(rows, verdicts);
    assert.deepEqual(order.map(({ pid }) => pid), orphan);
    const { stopped, skipped } = await stopProcesses(order, { readTable: readProcessTable, grace: 300 });
    assert.deepEqual([stopped.length, skipped.length], [2, 0]);
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.deepEqual([...orphan, ...owned, ...unmarked].map(processExists), [false, false, true, true, true, true]);
  });
});

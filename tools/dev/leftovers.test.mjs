import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { readLiveSessions } from "./leftovers.mjs";
import { processExists } from "./process-table.mjs";

const source = fileURLToPath(new URL("../../", import.meta.url));
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 진짜 저장소를 훑지 않게 도구를 옮겨 담은 임시 저장소에서 돌린다. `claude agents`는 산 세션이 없다고 답하는 가짜로 바꾸고,
 * docker는 닿지 않는 주소로 돌려 이 컴퓨터의 컨테이너를 보지 못하게 한다.
 */
describe("끝난 세션이 남긴 것 치우기", { skip: process.platform === "darwin" }, () => {
  const root = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), "eatbid-leftovers-")));
  const app = path.join(root, "apps/web");
  const bin = path.join(root, "bin");
  const log = path.join(root, ".git/eatbid/reap.log");
  for (const folder of [app, bin, path.join(root, "tools/agent-workflow"), path.join(root, ".claude/hooks")]) mkdirSync(folder, { recursive: true });
  cpSync(path.join(source, "tools/dev"), path.join(root, "tools/dev"), { recursive: true, filter: (from) => !/[\\/]sample|\.test\.mjs$/u.test(from) });
  cpSync(path.join(source, "tools/agent-workflow/runtime.mjs"), path.join(root, "tools/agent-workflow/runtime.mjs"));
  cpSync(path.join(source, ".claude/hooks/session-end.mjs"), path.join(root, ".claude/hooks/session-end.mjs"));
  execFileSync("git", ["init", "--quiet", root]);
  // 진짜 보드를 건드리지 않게, 받은 인자만 적는 가짜 명령으로 바꾼다.
  const boardCall = path.join(root, "board-call.txt");
  writeFileSync(path.join(root, "tools/agent-workflow/cli.mjs"), `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(boardCall)}, process.argv.slice(2).join(" "));`);
  writeFileSync(path.join(bin, "claude.cmd"), "@echo []\r\n");
  writeFileSync(path.join(bin, "claude"), "#!/bin/sh\necho '[]'\n");
  chmodSync(path.join(bin, "claude"), 0o755);
  writeFileSync(path.join(app, "fake-fixture-server.ts"), "console.log(process.pid); setInterval(() => {}, 1000);");
  writeFileSync(path.join(app, "launch.mjs"), `
    import { spawn } from "node:child_process";
    const server = spawn(process.execPath, ["fake-fixture-server.ts"], { stdio: ["ignore", "pipe", "ignore"], detached: true, windowsHide: true });
    server.stdout.once("data", (text) => { process.stdout.write(text); process.exit(0); });`);

  const environment = (extra) => {
    const env = { ...process.env, CI: "", DOCKER_HOST: "tcp://127.0.0.1:1", ...extra };
    for (const key of ["CLAUDE_CODE_EXECPATH", "CLAUDE_CODE_SESSION_ID", "DOCKER_CONTEXT"]) delete env[key];
    const pathKey = Object.keys(env).find((key) => key.toUpperCase() === "PATH");
    return { ...env, [pathKey]: `${bin}${path.delimiter}${env[pathKey]}` };
  };
  const pids = [];
  after(async () => {
    for (const pid of pids) if (processExists(pid)) process.kill(pid, "SIGKILL");
    await pause(300);
    rmSync(root, { recursive: true, force: true, maxRetries: 10 });
  });

  test("목록 보기는 아무것도 끄지 않고, 종료 훅은 카드 옮기기를 맡기고 세션이 사라진 뒤에만 끄고 기록한다", async () => {
    const session = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore", windowsHide: true });
    pids.push(session.pid);
    const env = environment({ CLAUDE_PID: String(session.pid) });
    const server = Number(execFileSync(process.execPath, ["launch.mjs"], { cwd: app, env, encoding: "utf8" }));
    pids.push(server);

    // 세션이 아직 살아 있는데 훅이 돌아왔으면 정리를 기다리지 않은 것이다. 바쁜 컴퓨터에서 흔들리는 초 단위 단언을 쓰지 않는다.
    const hook = spawnSync(process.execPath, [path.join(root, ".claude/hooks/session-end.mjs")], { cwd: app, env, input: '{"reason":"other"}', encoding: "utf8", timeout: 20_000 });
    assert.deepEqual([hook.status, hook.stderr], [0, ""]);
    const list = () => spawnSync(process.execPath, [path.join(root, "tools/dev/leftovers.mjs")], { cwd: root, env, encoding: "utf8" }).stdout;
    assert.match(list(), new RegExp(`남김: PID ${server} .*띄운 세션이 살아 있음`, "u"));
    assert.equal(processExists(server), true);

    session.kill("SIGKILL");
    const deadline = Date.now() + 30_000;
    while ((processExists(server) || !existsSync(log) || !existsSync(boardCall)) && Date.now() < deadline) await pause(200);
    assert.equal(readFileSync(boardCall, "utf8"), "board-sync");
    assert.equal(processExists(server), false);
    assert.match(readFileSync(log, "utf8"), new RegExp(`껐습니다: PID ${server} .*fixture 서버, 띄운 세션이 끝남\\(PID ${session.pid}\\)`, "u"));
  });

  test("끝난 세션의 서버라도 --apply 없이는 끌 예정이라고만 말한다", () => {
    const server = Number(execFileSync(process.execPath, ["launch.mjs"], { cwd: app, env: environment({ CLAUDE_PID: "4194305" }), encoding: "utf8" }));
    pids.push(server);
    const result = spawnSync(process.execPath, [path.join(root, "tools/dev/leftovers.mjs")], { cwd: root, env: environment({}), encoding: "utf8" });
    assert.match(result.stdout, new RegExp(`끌 예정입니다: PID ${server} `, "u"));
    assert.match(result.stdout, /컨테이너는 보지 못했습니다/u);
    assert.equal(processExists(server), true);
    assert.equal(spawnSync(process.execPath, [path.join(root, "tools/dev/leftovers.mjs"), "--aply"], { cwd: root, env: environment({}) }).status, 1);
  });

  test("hook이 부르면 오래된 빌드 결과물을 지워 기록하고 하루 안에는 다시 보지 않는다", () => {
    const output = path.join(root, ".claude/worktrees/old-tree/apps/web/.next");
    writeFileSync(path.join(root, ".git/info/exclude"), ".claude/\n");
    const leave = () => {
      mkdirSync(output, { recursive: true });
      writeFileSync(path.join(output, "a.js"), "x");
      const before = new Date(Date.now() - 10 * 86_400_000);
      for (const entry of [path.join(output, "a.js"), output]) utimesSync(entry, before, before);
    };
    // 60초 간격 표시는 지워, 프로세스 정리가 아니라 빌드 결과물의 하루 간격만 본다.
    const hook = () => {
      rmSync(path.join(root, ".git/eatbid/reap.last"), { force: true });
      const result = spawnSync(process.execPath, [path.join(root, "tools/dev/leftovers.mjs"), "--from-hook", "--apply"], { cwd: root, env: environment({}), encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
    };
    rmSync(path.join(root, ".git/eatbid/reap.builds.last"), { force: true });

    leave();
    hook();
    assert.equal(existsSync(output), false);
    assert.match(readFileSync(log, "utf8"), /빌드 결과물을 지웠습니다: old-tree — \.next 1MB/u);

    leave();
    hook();
    assert.equal(existsSync(output), true);
  });

  test("claude를 부를 수 없으면 산 세션을 모른다고 답한다", async () => {
    assert.equal(await readLiveSessions({ env: { CLAUDE_CODE_EXECPATH: path.join(root, "없는-파일") }, timeout: 1 }), null);
  });
});

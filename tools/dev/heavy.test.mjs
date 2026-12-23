import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { heavyLockPath, readHeavyLock } from "./heavy-lock.mjs";
import { buildSpawn, parseHeavyArguments } from "./heavy.mjs";

const CLI = fileURLToPath(new URL("./heavy.mjs", import.meta.url));
const scratch = mkdtempSync(path.join(os.tmpdir(), "eatbid-heavy-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 5 }));

let sequence = 0;
/** 진짜 저장소의 잠금을 건드리지 않게 빈 저장소를 흉내 낸 폴더에서 돌린다. */
function repository() {
  const root = path.join(scratch, `저장소 ${(sequence += 1)}`);
  mkdirSync(path.join(root, ".git"), { recursive: true });
  return { root, file: heavyLockPath(path.join(root, ".git")) };
}

/** 이 시험은 GitHub Actions에서도 돈다. 거기서 잠금을 건너뛰는 동작이 다른 시험을 가리지 않게 `GITHUB_ACTIONS`를 비운다. */
const environment = (extra = {}) => ({ ...process.env, GITHUB_ACTIONS: "", EATBID_HEAVY_LOCK: "", ...extra });

const heavy = (root, args, extra) => spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: "utf8", env: environment(extra) });

/** 셸 인용을 타지 않게 돌릴 일을 파일로 둔다. */
function script(root, name, source) {
  writeFileSync(path.join(root, name), source);
  return name;
}

const liveOwner = () => ({
  token: "산-주인", pid: process.pid, processStartedAt: Math.round(Date.now() - process.uptime() * 1000),
  acquiredAt: Date.now(), branch: "feat/1-a", command: "pnpm test",
});

function plantLock(file, owner) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(owner));
}

describe("pnpm heavy 인자", () => {
  test("pnpm이 넘기는 앞의 --와 명령 뒤의 옵션을 구분한다", () => {
    assert.deepEqual(parseHeavyArguments(["--", "pnpm", "test"]), { mode: "run", waitMinutes: 30, command: ["pnpm", "test"] });
    assert.deepEqual(parseHeavyArguments(["--wait", "5", "--", "bun", "test", "--wait"]), { mode: "run", waitMinutes: 5, command: ["bun", "test", "--wait"] });
    assert.equal(parseHeavyArguments(["--status"]).mode, "status");
    assert.equal(parseHeavyArguments([]).mode, "error");
    assert.equal(parseHeavyArguments(["--wait", "금방", "pnpm"]).mode, "error");
    assert.equal(parseHeavyArguments(["--wiat", "5", "pnpm"]).mode, "error");
  });

  test("Windows에서는 빈칸이 든 인자를 묶고, cmd가 다르게 읽을 인자는 거절한다", () => {
    assert.deepEqual(buildSpawn(["pnpm", "--filter", "@eatbid/web", "test"], "win32"), { command: "pnpm --filter @eatbid/web test", args: [], shell: true });
    assert.equal(buildSpawn(["node", "내 폴더/a&b.mjs"], "win32").command, 'node "내 폴더/a&b.mjs"');
    assert.throws(() => buildSpawn(["node", "%PATH%"], "win32"), /넘길 수 없/u);
    assert.deepEqual(buildSpawn(["node", "%PATH%"], "linux"), { command: "node", args: ["%PATH%"], shell: false });
  });

  test("빈칸이 든 인자 하나뿐이면 셸 명령 글로 돌린다", () => {
    assert.deepEqual(buildSpawn(["pnpm build && pnpm test"], "win32"), { command: "pnpm build && pnpm test", args: [], shell: true });
  });
});

describe("pnpm heavy 실행", () => {
  test("명령의 종료 코드를 그대로 내고, 낮은 우선순위를 물려주고, 끝나면 잠금을 푼다", () => {
    const { root, file } = repository();
    const job = script(root, "job.mjs", `
      import { readFileSync } from "node:fs"; import os from "node:os";
      const owner = JSON.parse(readFileSync(process.argv[2], "utf8"));
      console.log(JSON.stringify({ command: owner.command, priority: os.getPriority() }));
      process.exit(3);`);
    const result = heavy(root, ["--", "node", job, file]);
    assert.equal(result.status, 3, result.stderr);
    const seen = JSON.parse(result.stdout);
    assert.match(seen.command, /^node job\.mjs/u);
    assert.equal(seen.priority, os.constants.priority.PRIORITY_BELOW_NORMAL);
    assert.equal(existsSync(file), false);
  });

  test("산 주인이 있으면 누가 쓰는지 말하고 75로 끝나며 명령은 돌지 않는다", () => {
    const { root, file } = repository();
    plantLock(file, liveOwner());
    const job = script(root, "job.mjs", `import { writeFileSync } from "node:fs"; writeFileSync("돌았음", "");`);
    const result = heavy(root, ["--wait", "0", "--", "node", job]);
    assert.equal(result.status, 75);
    assert.match(result.stderr, /feat\/1-a에서 `pnpm test` 실행 중/u);
    assert.equal(existsSync(path.join(root, "돌았음")), false);
    assert.equal(readHeavyLock(file).owner.token, "산-주인");
    assert.match(heavy(root, ["--status"]).stdout, /feat\/1-a/u);
  });

  test("GitHub Actions와 이미 잠금을 쥔 명령의 안쪽에서는 기다리지 않고 돌리고, 로컬에서 CI=1을 붙인 것은 기다린다", () => {
    const { root, file } = repository();
    plantLock(file, liveOwner());
    const job = script(root, "job.mjs", "process.exit(4);");
    assert.equal(heavy(root, ["--wait", "0", "--", "node", job], { GITHUB_ACTIONS: "true" }).status, 4);
    assert.equal(heavy(root, ["--wait", "0", "--", "node", job], { CI: "1" }).status, 75);
    assert.equal(heavy(root, ["--wait", "0", "--", "node", job], { EATBID_HEAVY_LOCK: "산-주인" }).status, 4);
    assert.equal(readHeavyLock(file).owner.token, "산-주인");
  });

  test("감싸개만 강제로 끊겨도 명령이 도는 동안은 다음 명령이 잠금을 넘겨받지 않는다", { skip: process.platform === "darwin" }, async () => {
    const { root, file } = repository();
    const stop = path.join(root, "그만");
    const job = script(root, "job.mjs", `
      import { existsSync, writeFileSync } from "node:fs";
      writeFileSync("시작", ""); while (!existsSync("그만")) await new Promise((done) => setTimeout(done, 50)); writeFileSync("끝", "");`);
    const until = async (ready) => {
      for (const deadline = Date.now() + 20_000; !ready(); await new Promise((done) => setTimeout(done, 50))) assert.ok(Date.now() < deadline, String(ready));
    };
    const wrapper = spawn(process.execPath, [CLI, "--", "node", job], { cwd: root, env: environment(), stdio: "ignore" });
    try {
      await until(() => existsSync(path.join(root, "시작")));
      wrapper.kill("SIGKILL");
      await until(() => wrapper.exitCode !== null || wrapper.signalCode !== null);
      const { token } = readHeavyLock(file).owner;
      assert.equal(heavy(root, ["--wait", "0", "--", "node", "-v"]).status, 75);
      assert.equal(readHeavyLock(file).owner?.token, token, "도는 명령의 잠금을 치우면 안 된다");
    } finally {
      writeFileSync(stop, "");
    }
    await until(() => existsSync(path.join(root, "끝")));
    const next = heavy(root, ["--wait", "1", "--", "node", "-v"]);
    assert.equal(next.status, 0, next.stderr);
    assert.match(next.stderr, /주인 프로세스가 죽은 잠금을 넘겨받습니다/u);
  });

  test("죽은 주인의 잠금 앞에 셋이 몰려도 한 번에 하나씩만 돈다", async () => {
    const { root, file } = repository();
    plantLock(file, { ...liveOwner(), token: "죽은-주인", pid: 2 ** 22 + 1 });
    const log = path.join(root, "log");
    const job = script(root, "job.mjs", `
      import { appendFileSync } from "node:fs";
      appendFileSync("log", "시작\\n"); await new Promise((done) => setTimeout(done, 150)); appendFileSync("log", "끝\\n");`);
    const codes = await Promise.all([1, 2, 3].map(() => new Promise((resolve) => {
      spawn(process.execPath, [CLI, "--", "node", job], { cwd: root, env: environment(), stdio: "ignore" }).on("exit", resolve);
    })));
    assert.deepEqual(codes, [0, 0, 0]);
    assert.equal(readFileSync(log, "utf8"), "시작\n끝\n".repeat(3));
    assert.equal(existsSync(file), false);
  });
});

import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, mock, test } from "node:test";
import { fileURLToPath } from "node:url";

import { HeavyLockTimeout, acquireHeavyLock, createAliveCheck, describeTicket, heavyLockPath, heavyQueuePath, readHeavyLock, readHeavyQueue } from "./heavy-lock.mjs";

const CLI = fileURLToPath(new URL("./heavy.mjs", import.meta.url));
const LOCK_MODULE = new URL("./heavy-lock.mjs", import.meta.url).href;
const scratch = mkdtempSync(path.join(os.tmpdir(), "eatbid-heavy-queue-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 5 }));

let sequence = 0;
/** 진짜 저장소의 잠금을 건드리지 않게 빈 저장소를 흉내 낸 폴더에서 돌린다. */
function repository() {
  const root = path.join(scratch, String((sequence += 1)));
  const file = heavyLockPath(path.join(root, ".git"));
  mkdirSync(heavyQueuePath(file), { recursive: true });
  return { root, file, queue: heavyQueuePath(file) };
}

const NO_SUCH_PID = 2 ** 22 + 1;
const self = () => ({ pid: process.pid, processStartedAt: Math.round(Date.now() - process.uptime() * 1000) });
const description = { branch: "chore/2-b", worktree: "2-b", command: "pnpm build" };

/** 다른 명령이 세워 둔 대기표다. 정하지 않으면 1분 전에 와서 지금도 기다리는 산 명령이다. */
function plantTicket(queue, { arrivedAt = Date.now() - 60_000, token = "앞선-명령", content, ...rest } = {}) {
  const ticket = { token, ...self(), arrivedAt, deadline: Date.now() + 600_000, branch: "feat/1-a", command: "pnpm test", ...rest };
  const file = path.join(queue, `${arrivedAt}-${token}.json`);
  writeFileSync(file, content ?? JSON.stringify(ticket));
  return file;
}

const plantLock = (file, owner) => writeFileSync(file, JSON.stringify({ token: "산-주인", ...self(), acquiredAt: Date.now(), branch: "feat/9-z", command: "pnpm test:e2e", ...owner }));
/** 한 번만 해 보고 못 잡으면 실패한다. */
const tryOnce = (file, options) => acquireHeavyLock({ file, description, deadline: Date.now(), ...options });

describe("무거운 명령의 순번", () => {
  test("먼저 온 산 명령이 기다리면 잠금이 비어 있어도 잡지 않고, 앞에 몇이 있는지 알린다", async () => {
    const { file, queue } = repository();
    plantTicket(queue, { token: "첫째", arrivedAt: Date.now() - 60_000 });
    plantTicket(queue, { token: "둘째", arrivedAt: Date.now() - 30_000 });
    await assert.rejects(tryOnce(file), (error) => error instanceof HeavyLockTimeout && error.ahead === 2);
    assert.equal(readHeavyLock(file).state, "free");
  });

  test("나중에 온 명령의 대기표는 기다리지 않는다", async () => {
    const { file, queue } = repository();
    plantTicket(queue, { arrivedAt: Date.now() + 60_000 });
    const lock = await tryOnce(file);
    assert.equal(readHeavyLock(file).owner.token, lock.token);
    lock.release();
  });

  test("잠금을 누가 쓰는지와 앞에 몇이 있는지를 함께 알리고, 뒤에서는 주인의 생존을 묻지 않는다", async () => {
    const { file, queue } = repository();
    plantLock(file);
    plantTicket(queue);
    const seen = [];
    let asked = 0;
    await assert.rejects(tryOnce(file, { onWait: (owner, ahead) => seen.push([owner.token, ahead]), holdersOf: async () => { asked += 1; return []; } }));
    assert.deepEqual(seen, [["산-주인", 1]]);
    assert.equal(asked, 0);
    assert.equal(readHeavyLock(file).owner.token, "산-주인");
  });

  test("잠금을 막 잡은 명령의 대기표가 아직 남아 있어도 앞에 기다리는 수로 세지 않는다", async () => {
    const { file, queue } = repository();
    plantLock(file, { token: "막-잡음" });
    plantTicket(queue, { token: "막-잡음" });
    const seen = [];
    await assert.rejects(tryOnce(file, { onWait: (_owner, ahead) => seen.push(ahead) }), (error) => error.ahead === 0);
    assert.deepEqual(seen, [0]);
  });

  test("맨 앞이 살아 있는데 빈 잠금을 10초 동안 잡지 않으면 뒤에서 잡는다", async () => {
    const { file, queue } = repository();
    mock.timers.enable({ apis: ["Date"], now: Date.now() });
    try {
      const startedAt = Date.now();
      plantTicket(queue);
      const lock = await acquireHeavyLock({ file, description, deadline: startedAt + 60_000, isAlive: () => true, sleep: async (ms) => mock.timers.tick(ms) });
      const waited = Date.now() - startedAt;
      assert.ok(waited >= 10_000 && waited < 12_000, `${waited}ms`);
      lock.release();
    } finally {
      mock.timers.reset();
    }
  });

  test("잡거나 마감이 지나면 자기 대기표를 지우고 남의 것은 둔다", async () => {
    const { file, queue } = repository();
    const lock = await tryOnce(file);
    assert.deepEqual(readdirSync(queue), []);
    const other = plantTicket(queue);
    let waiting = 0;
    await assert.rejects(tryOnce(file, { onWait: () => { waiting = readdirSync(queue).length; } }));
    assert.equal(waiting, 2, "기다리는 동안에는 자기 대기표가 있어야 한다");
    assert.deepEqual(readdirSync(queue), [path.basename(other)]);
    lock.release();
  });
});

describe("주인이 떠난 대기표", () => {
  const passes = async (ticket, options) => {
    const { file, queue } = repository();
    const planted = plantTicket(queue, ticket);
    const lock = await tryOnce(file, options);
    lock.release();
    assert.equal(existsSync(planted), false, "떠난 명령의 대기표를 치워야 한다");
  };

  test("프로세스가 죽었으면 치우고 잡는다", () => passes({ pid: NO_SUCH_PID }));

  test("같은 PID라도 생성 시각이 다르면 재사용된 번호라 치우고 잡는다", () => passes({}, { isAlive: createAliveCheck({ exists: () => true, startedAt: () => 900_000 }) }));

  test("살아 있어도 자기 마감이 지났으면 치우고 잡는다", () => passes({ deadline: Date.now() - 1 }));

  test("쓰다 만 것은 10초까지만 기다린다", async () => {
    await passes({ content: "{쓰다 만" });
    const { file, queue } = repository();
    plantTicket(queue, { content: "", arrivedAt: Date.now() - 1_000 });
    await assert.rejects(tryOnce(file), HeavyLockTimeout);
  });

  test("지금 열 수 없는 것은 오래됐어도 떠난 것으로 보지 않는다", async () => {
    const { file, queue } = repository();
    // 폴더는 읽으면 늘 오류 코드가 난다. Windows에서 다른 프로그램이 쥐고 있는 파일과 같은 갈래다.
    mkdirSync(path.join(queue, `${Date.now() - 60_000}-열-수-없음.json`));
    await assert.rejects(tryOnce(file), (error) => error.ahead === 1);
  });

  test("대기표를 둘 수 없어도 명령은 돈다", async () => {
    const { file, queue } = repository();
    rmSync(queue, { recursive: true });
    writeFileSync(queue, "폴더 자리에 놓인 파일");
    const lock = await tryOnce(file);
    assert.equal(readHeavyLock(file).owner.token, lock.token);
    lock.release();
  });

  test("우리가 만들지 않은 파일은 차례에 넣지도 지우지도 않는다", async () => {
    const { file, queue } = repository();
    writeFileSync(path.join(queue, "메모.json"), "{}");
    (await tryOnce(file)).release();
    assert.deepEqual(readdirSync(queue), ["메모.json"]);
  });

  test("생성 시각은 맨 앞 하나만 묻는다", async () => {
    const { file, queue } = repository();
    for (const [index, token] of ["첫째", "둘째", "셋째"].entries()) plantTicket(queue, { token, arrivedAt: Date.now() - 60_000 + index });
    let asked = 0;
    const isAlive = createAliveCheck({ exists: () => true, startedAt: () => { asked += 1; return null; } });
    await assert.rejects(tryOnce(file, { isAlive }), (error) => error.ahead === 3);
    assert.equal(asked, 1);
  });
});

test("기다리는 명령을 온 순서로 읽고, 떠난 것은 빼되 읽기만 한다", () => {
  const { file, queue } = repository();
  plantTicket(queue, { token: "둘째", arrivedAt: Date.now() - 10_000, branch: "fix/2-b" });
  plantTicket(queue, { token: "첫째", arrivedAt: Date.now() - 20_000, branch: "fix/1-a" });
  plantTicket(queue, { token: "떠남", arrivedAt: Date.now() - 30_000, pid: NO_SUCH_PID });
  let asked = 0;
  const isAlive = createAliveCheck({ exists: () => true, startedAt: () => { asked += 1; return null; } });
  assert.deepEqual(readHeavyQueue(file, isAlive).map(({ branch }) => branch), ["fix/1-a", "fix/2-b"]);
  assert.equal(asked, 1, "생성 시각을 묻는 것은 느려서 여럿이 기다려도 하나만 묻는다");
  assert.equal(readdirSync(queue).length, 3);
  assert.deepEqual(readHeavyQueue(heavyLockPath(path.join(scratch, "없는 폴더"))), []);
});

test("대기표 설명은 가지·명령·PID·몇 분째인지를 말한다", () => {
  assert.match(describeTicket({ pid: 7, branch: "feat/1-a", command: "pnpm test", arrivedAt: 0 }, 12 * 60_000), /feat\/1-a에서 `pnpm test` — PID 7, \d{2}:\d{2}부터 12분째 기다림/u);
});

describe("여러 프로세스가 함께 기다릴 때", () => {
  const environment = { ...process.env, GITHUB_ACTIONS: "", EATBID_HEAVY_LOCK: "" };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (ready) => {
    for (const deadline = Date.now() + 60_000; !ready(); await sleep(20)) assert.ok(Date.now() < deadline, String(ready));
  };
  const ended = (child) => new Promise((resolve) => child.on("exit", (code) => resolve(code)));
  /** 돌기 시작한 때와 끝난 때를 적는다. 둘이 함께 돌면 시작이 두 번 이어진다. */
  const JOB = `
    import { appendFileSync } from "node:fs";
    const name = process.argv[2];
    appendFileSync("log", name + " 시작\\n"); await new Promise((done) => setTimeout(done, 150)); appendFileSync("log", name + " 끝\\n");`;
  /** 시험이 중간에 실패해도 기다리던 명령을 남기지 않는다. */
  const started = [];
  after(() => started.forEach((child) => child.kill("SIGKILL")));
  const ran = (names) => names.map((name) => `${name} 시작\n${name} 끝\n`).join("");

  function stage() {
    const place = repository();
    writeFileSync(path.join(place.root, "job.mjs"), JOB);
    const start = (args) => {
      const child = spawn(process.execPath, args, { cwd: place.root, env: environment, stdio: "ignore" });
      started.push(child);
      return child;
    };
    return {
      ...place,
      log: () => readFileSync(path.join(place.root, "log"), "utf8"),
      start,
      /** 명령을 띄우고 대기표를 세울 때까지 기다린다. 온 순서를 시험이 정한다. */
      async join(name) {
        const before = readdirSync(place.queue).length;
        const child = start([CLI, "--wait", "2", "--", "node", "job.mjs", name]);
        await until(() => readdirSync(place.queue).length > before);
        return child;
      },
    };
  }

  test("셋이 기다리면 온 순서대로 돌고 대기표를 남기지 않는다", async () => {
    const { file, queue, join, log } = stage();
    plantLock(file);
    const children = [await join("가"), await join("나"), await join("다")];
    const codes = Promise.all(children.map(ended));
    rmSync(file);
    assert.deepEqual(await codes, [0, 0, 0]);
    assert.equal(log(), ran(["가", "나", "다"]));
    assert.deepEqual(readdirSync(queue), []);
    assert.equal(existsSync(file), false);
  });

  test("맨 앞이 강제로 끝나면 다음 명령이 잡는다", async () => {
    const { file, queue, join, log } = stage();
    plantLock(file);
    const first = await join("가");
    const second = await join("나");
    const code = ended(second);
    const killed = ended(first);
    first.kill("SIGKILL");
    await killed;
    rmSync(file);
    assert.equal(await code, 0);
    assert.equal(log(), ran(["나"]));
    assert.deepEqual(readdirSync(queue), []);
  });

  test("대기표를 모르는 옛 판이 섞여도 한 번에 하나씩만 돈다", async () => {
    const { root, file, start, log } = stage();
    // 옛 판이 하던 일이다: 잠금 파일을 배타로 만들어 보고, 못 만들면 쉬었다가 다시 만든다. 죽은 주인의 잠금을 넘겨받는 일은 흉내 내지 않는다.
    writeFileSync(path.join(root, "old.mjs"), `
      import { spawnSync } from "node:child_process"; import { unlinkSync, writeFileSync } from "node:fs";
      const owner = JSON.stringify({ token: process.argv[2], pid: process.pid, processStartedAt: Date.now() - process.uptime() * 1000, acquiredAt: Date.now(), command: "옛 판" });
      for (;;) {
        try { writeFileSync(process.argv[3], owner, { flag: "wx" }); break; } catch (error) { if (!["EEXIST", "EPERM", "EACCES", "EBUSY"].includes(error.code)) throw error; }
        await new Promise((done) => setTimeout(done, 20));
      }
      spawnSync(process.execPath, ["job.mjs", process.argv[2]]); unlinkSync(process.argv[3]);`);
    plantLock(file);
    const names = ["옛1", "새1", "옛2", "새2", "옛3", "새3"];
    const codes = Promise.all(names.map((name) => ended(start(name.startsWith("옛") ? ["old.mjs", name, file] : [CLI, "--wait", "2", "--", "node", "job.mjs", name]))));
    await sleep(500);
    rmSync(file);
    assert.deepEqual(await codes, names.map(() => 0));
    const order = [...log().matchAll(/(\S+) 시작/gu)].map(([, name]) => name);
    assert.equal(log(), ran(order), "하나가 끝나기 전에 다른 하나가 시작했다");
    assert.deepEqual([...order].sort(), [...names].sort());
  });

  test("기다리다 프로세스가 끝나면 대기표를 남기지 않는다", async () => {
    const { root, file, queue, start } = stage();
    plantLock(file);
    writeFileSync(path.join(root, "quit.mjs"), `
      import { readdirSync } from "node:fs"; import { acquireHeavyLock } from ${JSON.stringify(LOCK_MODULE)};
      await acquireHeavyLock({ file: process.argv[2], description: {}, deadline: Date.now() + 60_000, onWait: () => process.exit(readdirSync(process.argv[3]).length) });`);
    assert.equal(await ended(start(["quit.mjs", file, queue])), 1, "끝나는 순간에는 자기 대기표가 있어야 한다");
    assert.deepEqual(readdirSync(queue), []);
  });

  // Windows의 kill은 신호를 보내지 않고 바로 끝낸다. 그때 남는 대기표는 위의 "강제로 끝나면"이 다룬다.
  test("기다리는 명령을 Ctrl+C로 끊으면 대기표를 지우고 130으로 끝난다", { skip: process.platform === "win32" }, async () => {
    const { file, queue, join } = stage();
    plantLock(file);
    const child = await join("가");
    const code = ended(child);
    child.kill("SIGINT");
    assert.equal(await code, 130);
    assert.deepEqual(readdirSync(queue), []);
  });

  test("--status는 주인과 함께 기다리는 명령을 온 순서로 보이고, 마감이 지난 안내는 앞에 있던 수를 말한다", () => {
    const { root, file, queue } = repository();
    plantLock(file);
    plantTicket(queue, { token: "둘째", arrivedAt: Date.now() - 60_000, branch: "fix/2-b" });
    plantTicket(queue, { token: "첫째", arrivedAt: Date.now() - 120_000, branch: "fix/1-a" });
    const heavy = (...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: "utf8", env: environment });
    assert.match(heavy("--status").stdout, /^feat\/9-z에서 .*\n기다리는 명령 2개\(온 순서\)\n {2}1\. fix\/1-a에서 .*\n {2}2\. fix\/2-b에서 .*\n$/u);
    const late = heavy("--wait", "0", "--", "node", "-v");
    assert.equal(late.status, 75);
    assert.match(late.stderr, /feat\/9-z에서 .*앞에서 2개가 기다립니다/u);
    rmSync(file);
    assert.match(heavy("--wait", "0", "--", "node", "-v").stderr, /돌리지 않았습니다\. 앞에서 2개가 기다립니다/u, "빈 잠금을 못 읽은 잠금처럼 말하지 않는다");
  });
});

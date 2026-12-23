import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, mock, test } from "node:test";

import { HeavyLockTimeout, acquireHeavyLock, createOwnerProbe, describeOwner, heavyLockPath, readHeavyLock } from "./heavy-lock.mjs";

const scratch = mkdtempSync(path.join(os.tmpdir(), "eatbid-heavy-lock-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

let sequence = 0;
/** 시험마다 새 git 공통 디렉터리를 흉내 내고, 주인이 있으면 그 내용으로 잠금을 미리 심는다. */
function lockFile(owner) {
  const file = heavyLockPath(path.join(scratch, String((sequence += 1))));
  mkdirSync(path.dirname(file), { recursive: true });
  if (owner !== undefined) writeFileSync(file, typeof owner === "string" ? owner : JSON.stringify(owner));
  return file;
}

const OWNER = { token: "앞선-주인", pid: 4242, processStartedAt: 1_000, acquiredAt: Date.now(), branch: "feat/1-a", command: "pnpm test" };
const description = { branch: "chore/2-b", worktree: "2-b", command: "pnpm build" };
const soon = () => Date.now() + 5_000;

describe("무거운 명령 잠금", () => {
  test("비어 있으면 바로 잡아 주인을 적고, 풀면 파일이 사라진다", async () => {
    const file = lockFile();
    const lock = await acquireHeavyLock({ file, description, deadline: soon() });
    const { owner } = readHeavyLock(file);
    assert.equal(owner.pid, process.pid);
    assert.equal(owner.branch, "chore/2-b");
    assert.equal(owner.command, "pnpm build");
    assert.ok(Math.abs(owner.acquiredAt - Date.now()) < 5_000);
    lock.release();
    assert.equal(existsSync(file), false);
  });

  test("산 주인이 있으면 누구인지 알리며 기다렸다가 풀린 뒤 잡는다", async () => {
    const file = lockFile(OWNER);
    const seen = [];
    let polls = 0;
    const lock = await acquireHeavyLock({
      file, description, deadline: soon(), holdersOf: async () => [4242],
      onWait: (owner) => seen.push(owner.branch),
      sleep: async () => { if ((polls += 1) === 3) rmSync(file); },
    });
    assert.deepEqual(seen, ["feat/1-a", "feat/1-a", "feat/1-a"]);
    assert.equal(readHeavyLock(file).owner.token, lock.token);
    lock.release();
  });

  test("마감 시각까지 풀리지 않으면 마지막으로 본 주인을 들고 실패하고 남의 잠금은 그대로 둔다", async () => {
    const file = lockFile(OWNER);
    await assert.rejects(
      acquireHeavyLock({ file, description, deadline: Date.now(), holdersOf: async () => [4242] }),
      (error) => error instanceof HeavyLockTimeout && error.owner.token === "앞선-주인",
    );
    assert.equal(readHeavyLock(file).owner.token, "앞선-주인");
  });

  test("죽은 주인의 잠금은 넘겨받고 누구 것이었는지 알린다", async () => {
    const file = lockFile(OWNER);
    const reclaimed = [];
    const lock = await acquireHeavyLock({ file, description, deadline: soon(), holdersOf: async () => [], onReclaim: (owner) => reclaimed.push(owner.pid) });
    assert.deepEqual(reclaimed, [4242]);
    assert.equal(readHeavyLock(file).owner.token, lock.token);
    assert.equal(existsSync(`${file}.reclaim`), false);
    lock.release();
  });

  test("풀 때 이미 다른 주인의 잠금이면 건드리지 않는다", async () => {
    const file = lockFile();
    const lock = await acquireHeavyLock({ file, description, deadline: soon() });
    writeFileSync(file, JSON.stringify(OWNER));
    lock.release();
    assert.equal(readHeavyLock(file).owner.token, "앞선-주인");
  });

  test("막 만들어 내용이 빈 잠금은 기다리고, 오래된 빈 잠금만 치운다", async () => {
    const fresh = lockFile("");
    await assert.rejects(acquireHeavyLock({ file: fresh, description, deadline: Date.now() }), HeavyLockTimeout);
    assert.equal(readFileSync(fresh, "utf8"), "");

    const old = lockFile("{쓰다 만");
    const past = new Date(Date.now() - 60_000);
    utimesSync(old, past, past);
    const lock = await acquireHeavyLock({ file: old, description, deadline: soon() });
    assert.equal(readHeavyLock(old).owner.token, lock.token);
    lock.release();
  });
});

describe("잠금 폴더에 쓸 수 없을 때", () => {
  const blocked = async (create) => {
    mock.timers.enable({ apis: ["Date"], now: Date.now() });
    let polls = 0;
    try {
      await acquireHeavyLock({ file: lockFile(), description, deadline: Date.now() + 1_800_000, create, sleep: async (ms) => { polls += 1; mock.timers.tick(ms); } });
      return { polls };
    } catch (error) {
      return { polls, error };
    } finally {
      mock.timers.reset();
    }
  };

  test("30분을 기다리지 않고 몇 초 안에 이유와 자리를 말하고 끝난다", async () => {
    const { error, polls } = await blocked(() => "EPERM");
    assert.match(error.message, /만들 수 없습니다\(EPERM\).*heavy-lock\.json/u);
    assert.ok(polls < 200, String(polls));
  });

  test("지우는 중인 파일처럼 잠깐 막힌 것은 기다렸다가 잡는다", async () => {
    let attempts = 0;
    const { error } = await blocked(() => ((attempts += 1) < 20 ? "EBUSY" : null));
    assert.equal(error, undefined);
  });
});

describe("잠금 주인의 생존 판정", () => {
  const probe = (overrides) => createOwnerProbe({ exists: () => true, startedAt: () => 1_000, readTable: async () => [], ...overrides });

  test("PID가 없으면 죽었고, 같은 PID라도 생성 시각이 다르면 재사용된 번호라 죽었다", async () => {
    assert.deepEqual(await probe({ exists: () => false })(OWNER), []);
    assert.deepEqual(await probe({ startedAt: () => 900_000 })(OWNER), []);
    assert.deepEqual(await probe()(OWNER), [4242]);
  });

  test("감싸개가 죽었어도 잠금의 토큰을 물려받은 명령이 돌면 산 주인이고, 그 명령이 끝나야 죽은 주인이다", async () => {
    let rows = [{ pid: 5151, heavyToken: OWNER.token }, { pid: 6161, heavyToken: "다른-잠금" }];
    let reads = 0;
    const holdersOf = probe({ exists: (pid) => rows.some((row) => row.pid === pid), readTable: async () => { reads += 1; return rows; } });
    assert.deepEqual([await holdersOf(OWNER), await holdersOf(OWNER)], [[5151], [5151]]);
    assert.equal(reads, 1, "찾은 명령이 남아 있는 동안은 표를 다시 읽지 않는다");
    rows = rows.slice(1);
    assert.deepEqual(await holdersOf(OWNER), []);
  });

  test("끊긴 시험이 남긴 서버와 그 도우미, 자식을 기다리는 셸은 잠금을 쓰는 것으로 세지 않는다", async () => {
    const row = (pid, parentPid, name, commandLine) => ({ pid, parentPid, name, commandLine, startedAt: 1_000, heavyToken: OWNER.token });
    const servers = [
      row(10, 1, "cmd.exe", 'cmd.exe /d /s /c "next dev"'), row(11, 10, "node.exe", "node node_modules/next/dist/bin/next dev"), row(12, 11, "node.exe", "node .next/dev/build/postcss.js"),
      row(13, 1, "bun.exe", "bun e2e/support/auction-contract-fixture-server.ts"),
    ];
    const holders = (rows) => probe({ exists: () => false, readTable: async () => rows })(OWNER);
    assert.deepEqual(await holders(servers), []);
    assert.deepEqual(await holders([...servers, row(14, 1, "bun.exe", "bun test src")]), [14]);
  });

  test("감싸개가 죽었는데 프로세스 표를 읽지 못하면 죽은 주인으로 본다", async () => {
    assert.deepEqual(await probe({ exists: () => false, readTable: async () => { throw new Error("못 읽음"); } })(OWNER), []);
  });

  test("생성 시각을 읽지 못하면 살아 있는 것으로 보고 기다린다", async () => {
    assert.deepEqual(await probe({ startedAt: () => null })(OWNER), [4242]);
  });

  test("기다리는 동안 생성 시각은 1분에 한 번만 묻는다", async () => {
    let asked = 0;
    let clock = 0;
    const holdersOf = probe({ startedAt: () => { asked += 1; return 1_000; }, now: () => clock });
    for (clock = 0; clock < 60_000; clock += 5_000) await holdersOf(OWNER);
    assert.equal(asked, 1);
    clock = 60_000;
    await holdersOf(OWNER);
    assert.equal(asked, 2);
  });

  test("이 프로세스를 실제 표로 읽어도 살아 있다고 답한다", async () => {
    const self = { token: "나", pid: process.pid, processStartedAt: Math.round(Date.now() - process.uptime() * 1000) };
    assert.deepEqual(await createOwnerProbe()(self), [process.pid]);
    assert.deepEqual(await createOwnerProbe()({ ...self, processStartedAt: self.processStartedAt - 3_600_000 }), process.platform === "darwin" ? [process.pid] : []);
  });
});

test("주인 설명은 가지·명령·PID·몇 분째인지를 말한다", () => {
  const text = describeOwner({ ...OWNER, acquiredAt: 0 }, 12 * 60_000);
  assert.match(text, /feat\/1-a에서 `pnpm test` 실행 중 — PID 4242, \d{2}:\d{2}부터 12분째/u);
  assert.match(describeOwner({ ...OWNER, pids: [1, 2, 3, 4, 5] }), /PID 1·2·3 외 2, /u);
  assert.match(describeOwner(null), /읽을 수 없/u);
});

import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";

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
      file, description, deadline: soon(), isAlive: () => true,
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
      acquireHeavyLock({ file, description, deadline: Date.now(), isAlive: () => true }),
      (error) => error instanceof HeavyLockTimeout && error.owner.token === "앞선-주인",
    );
    assert.equal(readHeavyLock(file).owner.token, "앞선-주인");
  });

  test("죽은 주인의 잠금은 넘겨받고 누구 것이었는지 알린다", async () => {
    const file = lockFile(OWNER);
    const reclaimed = [];
    const lock = await acquireHeavyLock({ file, description, deadline: soon(), isAlive: () => false, onReclaim: (owner) => reclaimed.push(owner.pid) });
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

describe("잠금 주인의 생존 판정", () => {
  const probe = (overrides) => createOwnerProbe({ exists: () => true, startedAt: () => 1_000, ...overrides });

  test("PID가 없으면 죽었고, 같은 PID라도 생성 시각이 다르면 재사용된 번호라 죽었다", () => {
    assert.equal(probe({ exists: () => false })(OWNER), false);
    assert.equal(probe({ startedAt: () => 900_000 })(OWNER), false);
    assert.equal(probe()(OWNER), true);
  });

  test("생성 시각을 읽지 못하면 살아 있는 것으로 보고 기다린다", () => {
    assert.equal(probe({ startedAt: () => null })(OWNER), true);
  });

  test("기다리는 동안 생성 시각은 1분에 한 번만 묻는다", () => {
    let asked = 0;
    let clock = 0;
    const alive = probe({ startedAt: () => { asked += 1; return 1_000; }, now: () => clock });
    for (clock = 0; clock < 60_000; clock += 5_000) alive(OWNER);
    assert.equal(asked, 1);
    clock = 60_000;
    alive(OWNER);
    assert.equal(asked, 2);
  });

  test("이 프로세스를 실제 표로 읽어도 살아 있다고 답한다", () => {
    const self = { token: "나", pid: process.pid, processStartedAt: Math.round(Date.now() - process.uptime() * 1000) };
    assert.equal(createOwnerProbe()(self), true);
    assert.equal(createOwnerProbe()({ ...self, processStartedAt: self.processStartedAt - 3_600_000 }), process.platform === "darwin");
  });
});

test("주인 설명은 가지·명령·PID·몇 분째인지를 말한다", () => {
  const text = describeOwner({ ...OWNER, acquiredAt: 0 }, 12 * 60_000);
  assert.match(text, /feat\/1-a에서 `pnpm test` 실행 중 — PID 4242, \d{2}:\d{2}부터 12분째/u);
  assert.match(describeOwner(null), /읽을 수 없/u);
});

import assert from "node:assert/strict";
import { realpathSync } from "node:fs";
import { describe, test } from "node:test";

import { imageName, processExists, processStartedAt, readProcessTable } from "./process-table.mjs";

const SELF_STARTED_AT = Date.now() - process.uptime() * 1000;

describe("프로세스 표", { skip: process.platform === "darwin" }, () => {
  test("이 시험 프로세스의 부모·생성 시각·작업 폴더를 맞게 읽는다", async () => {
    const self = (await readProcessTable()).find(({ pid }) => pid === process.pid);
    assert.equal(self.parentPid, process.ppid);
    assert.equal(imageName(self.name), "node");
    assert.ok(Math.abs(self.startedAt - SELF_STARTED_AT) < 3_000, String(self.startedAt - SELF_STARTED_AT));
    assert.equal(realpathSync.native(self.cwd), realpathSync.native(process.cwd()));
    assert.equal(self.environmentRead, true);
    assert.equal(self.claudePid, Number(process.env.CLAUDE_PID) || null);
    assert.equal(self.sessionId, process.env.CLAUDE_CODE_SESSION_ID ?? null);
  });

  test("한 프로세스의 생성 시각을 읽고, 없는 프로세스는 null이다", () => {
    assert.ok(Math.abs(processStartedAt(process.pid) - SELF_STARTED_AT) < 3_000);
    assert.equal(processStartedAt(4_194_305), null);
  });
});

test("프로세스가 있는지와 이미지 이름을 운영체제 차이 없이 답한다", () => {
  assert.deepEqual([processExists(process.pid), processExists(4_194_305)], [true, false]);
  assert.deepEqual(["Node.EXE", "python3.13", "next", undefined].map(imageName), ["node", "python", "next", ""]);
});

test("읽을 줄 모르는 운영체제에서는 빈 표가 아니라 오류를 낸다", async () => {
  await assert.rejects(readProcessTable({ platform: "darwin" }), /읽지 않습니다/u);
});

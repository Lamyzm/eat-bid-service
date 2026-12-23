import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import os from "node:os";
import { describe, test } from "node:test";

import { lowerSessionPriority } from "./session-priority.mjs";

const { PRIORITY_BELOW_NORMAL, PRIORITY_LOW, PRIORITY_NORMAL } = os.constants.priority;

describe("세션 우선순위 낮추기", () => {
  test("낮추면 그 프로세스가 뒤에 띄운 자식도 낮은 우선순위를 물려받는다", async (t) => {
    // 세션 흉내를 내는 프로세스다. 한 줄을 받을 때마다 자식을 띄워 자식의 우선순위를 답한다.
    const session = spawn(process.execPath, ["-e", `
      const { spawnSync } = require("node:child_process");
      process.stdin.on("data", () => {
        const child = spawnSync(process.execPath, ["-p", "os.getPriority()"], { encoding: "utf8" });
        process.stdout.write(child.stdout);
      });
      process.stdout.write("준비");
    `], { stdio: ["pipe", "pipe", "inherit"], windowsHide: true });
    t.after(() => session.kill());
    await once(session.stdout, "data");
    try {
      // 이미 낮춰진 세션에서 시험을 돌리면 처음부터 낮게 뜬다. 보통으로 올려 두고 본다. Linux는 낮춰진 셸에서 다시 올리지 못한다.
      os.setPriority(session.pid, PRIORITY_NORMAL);
    } catch {}

    assert.equal(lowerSessionPriority({ pid: session.pid }), true);

    assert.ok(os.getPriority(session.pid) >= PRIORITY_BELOW_NORMAL);
    session.stdin.write("\n");
    const [answer] = await once(session.stdout, "data");
    assert.ok(Number(answer) >= PRIORITY_BELOW_NORMAL, String(answer));
  });

  test("사용자가 더 낮춰 둔 세션은 올리지 않는다", () => {
    const set = () => assert.fail("바꾸면 안 된다");
    assert.equal(lowerSessionPriority({ pid: 10, get: () => PRIORITY_LOW, set }), true);
  });

  test("세션 PID를 모르면 자신을 대신 낮추지 않고 실패로 답한다", () => {
    const set = () => assert.fail("바꾸면 안 된다");
    for (const pid of [Number(undefined), Number(""), -1, 1.5]) assert.equal(lowerSessionPriority({ pid, set }), false, String(pid));
  });

  test("없는 프로세스거나 권한이 없으면 던지지 않고 실패로 답한다", () => {
    const refuse = (code) => () => { throw Object.assign(new Error("거부됨"), { code }); };
    assert.equal(lowerSessionPriority({ pid: 10, get: refuse("ESRCH") }), false);
    assert.equal(lowerSessionPriority({ pid: 10, get: () => PRIORITY_NORMAL, set: refuse("EPERM") }), false);
  });
});

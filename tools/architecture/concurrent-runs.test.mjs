import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test } from "node:test";

import { concurrentRunsFolder, joinConcurrentRuns } from "./concurrent-runs.mjs";

function temporaryFolder(t) {
  const root = mkdtempSync(path.join(tmpdir(), "eatbid-concurrent-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return concurrentRunsFolder(root);
}

describe("함께 도는 커밋 검사 세기", () => {
  test("들어온 만큼 세고 나가면 줄어든다", (t) => {
    const folder = temporaryFolder(t);
    const exists = () => true;
    const first = joinConcurrentRuns(folder, { pid: 101, exists });
    assert.equal(first.count(), 1);
    const second = joinConcurrentRuns(folder, { pid: 102, exists });
    assert.deepEqual([first.count(), second.count()], [2, 2]);
    second.leave();
    assert.equal(first.count(), 1);
    first.leave();
    assert.deepEqual(readdirSync(folder), []);
  });

  test("끊긴 검사가 남긴 표시와 PID를 다른 프로그램이 물려받은 표시는 세지 않고 지운다", (t) => {
    const folder = temporaryFolder(t);
    const run = joinConcurrentRuns(folder, { pid: 101, exists: (pid) => pid !== 102 });
    for (const name of ["102", "103", "104"]) writeFileSync(path.join(folder, name), "");
    const hourAgo = new Date(Date.now() - 60 * 60_000);
    utimesSync(path.join(folder, "103"), hourAgo, hourAgo);

    assert.equal(run.count(), 2);

    assert.deepEqual(readdirSync(folder).sort(), ["101", "104"]);
  });

  test("폴더를 쓸 수 없으면 커밋을 막지 않고 혼자 도는 것으로 센다", (t) => {
    const folder = temporaryFolder(t);
    writeFileSync(path.dirname(folder), "폴더가 있어야 할 자리의 파일");
    const run = joinConcurrentRuns(folder);
    assert.equal(run.count(), 1);
    run.leave();
  });

  test("표시를 지우지 못해도 통과한 커밋을 막지 않게 던지지 않는다", (t) => {
    const folder = temporaryFolder(t);
    const run = joinConcurrentRuns(folder, { pid: 101 });
    // 폴더는 파일을 지우는 호출로 지워지지 않는다. 다른 프로그램이 파일을 열어 둔 상황을 두 운영체제에서 똑같이 만든다.
    rmSync(path.join(folder, "101"));
    mkdirSync(path.join(folder, "101"));
    assert.doesNotThrow(() => run.leave());
  });
});

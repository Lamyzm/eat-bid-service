import assert from "node:assert/strict";
import { test } from "node:test";

import { CHANGED_BASE_ENV } from "../git/changed-paths.mjs";
import { CHAIN_LIMIT_BYTES, baseFromArgs, chainOf, judgeChains, listInstructionFiles } from "./check-instruction-size.mjs";

test("외부 스킬 사본 안의 AGENTS.md는 지침 사슬에서 뺀다", () => {
  assert.deepEqual(
    listInstructionFiles([
      "AGENTS.md",
      "apps/web/AGENTS.md",
      ".agents/skills/x/AGENTS.md",
      "apps/web/.claude/skills/y/AGENTS.md",
      "README.md",
    ]),
    ["AGENTS.md", "apps/web/AGENTS.md"],
  );
});

test("사슬은 뿌리에서 그 폴더까지 있는 AGENTS.md만 잇는다", () => {
  const files = ["AGENTS.md", "apps/AGENTS.md", "apps/web/AGENTS.md", "apps/server/AGENTS.md"];
  assert.deepEqual(chainOf("apps/web/AGENTS.md", files), ["AGENTS.md", "apps/AGENTS.md", "apps/web/AGENTS.md"]);
  assert.deepEqual(chainOf("AGENTS.md", files), ["AGENTS.md"]);
});

const sizes = (table) => (file) => table[file] ?? 0;

test("상한 안의 사슬은 늘어도 통과한다", () => {
  const files = ["AGENTS.md", "apps/web/AGENTS.md"];
  const { failed } = judgeChains({
    files,
    sizeNow: sizes({ "AGENTS.md": 10_000, "apps/web/AGENTS.md": 15_000 }),
    sizeAtBase: sizes({ "AGENTS.md": 9_000, "apps/web/AGENTS.md": 14_000 }),
  });
  assert.deepEqual(failed, []);
});

test("상한을 넘은 사슬은 기준보다 커지면 실패한다", () => {
  const files = ["AGENTS.md", "apps/web/AGENTS.md"];
  const { failed } = judgeChains({
    files,
    sizeNow: sizes({ "AGENTS.md": 15_000, "apps/web/AGENTS.md": 26_000 }),
    sizeAtBase: sizes({ "AGENTS.md": 15_000, "apps/web/AGENTS.md": 25_000 }),
  });
  assert.deepEqual(
    failed.map((result) => result.file),
    ["apps/web/AGENTS.md"],
  );
});

test("상한을 넘었어도 늘지 않았거나 줄었으면 통과한다", () => {
  const files = ["AGENTS.md", "apps/web/AGENTS.md"];
  const { failed, results } = judgeChains({
    files,
    sizeNow: sizes({ "AGENTS.md": 15_000, "apps/web/AGENTS.md": 24_000 }),
    sizeAtBase: sizes({ "AGENTS.md": 15_000, "apps/web/AGENTS.md": 25_000 }),
  });
  assert.deepEqual(failed, []);
  assert.equal(results.find((result) => result.file === "apps/web/AGENTS.md").over, true);
});

test("뿌리 지침을 늘리면 그 아래 넘친 사슬이 실패한다", () => {
  const files = ["AGENTS.md", "apps/web/AGENTS.md"];
  const { failed } = judgeChains({
    files,
    sizeNow: sizes({ "AGENTS.md": 15_100, "apps/web/AGENTS.md": 25_000 }),
    sizeAtBase: sizes({ "AGENTS.md": 15_000, "apps/web/AGENTS.md": 25_000 }),
  });
  assert.deepEqual(
    failed.map((result) => result.file),
    ["apps/web/AGENTS.md"],
  );
});

test("새로 만든 지침 폴더가 처음부터 상한을 넘으면 실패한다", () => {
  const files = ["AGENTS.md", "apps/server/AGENTS.md"];
  const { failed } = judgeChains({
    files,
    sizeNow: sizes({ "AGENTS.md": 15_000, "apps/server/AGENTS.md": CHAIN_LIMIT_BYTES }),
    sizeAtBase: sizes({ "AGENTS.md": 15_000 }),
  });
  assert.deepEqual(
    failed.map((result) => result.file),
    ["apps/server/AGENTS.md"],
  );
});

test("기준은 --base가 먼저이고 드라이버의 ref@커밋에서는 끝의 커밋만 쓰며 HEAD@{1} 같은 ref는 그대로 둔다", () => {
  assert.equal(baseFromArgs({ args: ["--base", "origin/main"], env: { [CHANGED_BASE_ENV]: "main@abc1234" } }), "origin/main");
  assert.equal(baseFromArgs({ args: [], env: { [CHANGED_BASE_ENV]: "origin/main@f1ce5c9" } }), "f1ce5c9");
  assert.equal(baseFromArgs({ args: [], env: { [CHANGED_BASE_ENV]: "HEAD@{1}" } }), "HEAD@{1}");
  assert.equal(baseFromArgs({ args: [], env: {} }), undefined);
});

test("값 없는 --base는 자동 탐색으로 강등하지 않고 멈춘다", () => {
  assert.throws(() => baseFromArgs({ args: ["--base"], env: {} }), /ref 값이 필요/u);
  assert.throws(() => baseFromArgs({ args: ["--base", "--all"], env: {} }), /ref 값이 필요/u);
});

test("실패한 사슬은 파일마다 지금·기준 크기를 남겨 어느 파일이 늘었는지 보인다", () => {
  const files = ["AGENTS.md", "apps/web/AGENTS.md"];
  const size = { "AGENTS.md": 20_000, "apps/web/AGENTS.md": 10_000 };
  const { failed } = judgeChains({
    files,
    sizeNow: (file) => size[file] + (file === "AGENTS.md" ? 10 : 0),
    sizeAtBase: (file) => size[file],
  });
  assert.equal(failed.length, 1);
  assert.deepEqual(failed[0].parts, [
    { file: "AGENTS.md", now: 20_010, base: 20_000 },
    { file: "apps/web/AGENTS.md", now: 10_000, base: 10_000 },
  ]);
});

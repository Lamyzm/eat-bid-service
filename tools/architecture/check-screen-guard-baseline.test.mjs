import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("./check-screen-guard-baseline.mjs", import.meta.url));
const LIST = "apps/web/e2e/support/screen-guard-baseline.json";

function repoWith(list) {
  const root = mkdtempSync(path.join(tmpdir(), "eatbid-screen-guard-"));
  const git = (...args) => execFileSync("git", args, { cwd: root, stdio: "ignore" });
  git("init", "-q");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  mkdirSync(path.join(root, path.dirname(LIST)), { recursive: true });
  writeFileSync(path.join(root, LIST), JSON.stringify(list));
  git("add", ".");
  git("commit", "-q", "-m", "base");
  return root;
}

function run(root) {
  return spawnSync(process.execPath, [cli], { env: { ...process.env, SCREEN_GUARD_ROOT: root, EATBID_CHANGED_BASE: "HEAD" }, encoding: "utf8" });
}

test("화면 결함 막기 목록에 열쇠를 손으로 더하면 실패하고 지우기만 하면 통과한다", () => {
  const root = repoWith({ "pointer-cursor": ["/work|button \"전체 #곳\""], "shift-selection": [] });
  try {
    assert.equal(run(root).status, 0);
    writeFileSync(path.join(root, LIST), JSON.stringify({ "pointer-cursor": ["/work|button \"전체 #곳\"", "/results|a \"새 위반\""], "shift-selection": [] }));
    const grown = run(root);
    assert.equal(grown.status, 1);
    assert.match(grown.stderr, /목록이 늘었습니다: pointer-cursor '\/results\|a "새 위반"'/u);
    writeFileSync(path.join(root, LIST), JSON.stringify({ "pointer-cursor": [], "shift-selection": [] }));
    assert.equal(run(root).status, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("e2e가 모르는 갈래 이름은 목록에 둘 수 없다", () => {
  const root = repoWith({ "pointer-cursor": [] });
  try {
    writeFileSync(path.join(root, LIST), JSON.stringify({ "pointer-cursor": [], "cursor-typo": ["x"] }));
    const failed = run(root);
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /알 수 없는 갈래 'cursor-typo'/u);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";

import { STALE_AFTER_MS, isInUse, judgeBuildOutput, reclaimBuildOutputs } from "./build-outputs.mjs";

// 커밋 hook 안에서 시험이 돌면 GIT_DIR이 `-C`보다 앞서, 임시 저장소 대신 진짜 저장소를 고친다.
for (const key of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR"]) delete process.env[key];

const NOW = Date.now();

describe("빌드 결과물 판정", () => {
  const verdict = (overrides) => judgeBuildOutput({ newest: NOW - STALE_AFTER_MS - 1, ignored: true, tracked: false, inUse: false, now: NOW, ...overrides });

  test("git이 무시하고 추적 파일이 없고 3일 넘게 안 바뀌었고 쓰는 곳이 없을 때만 지운다", () => {
    assert.equal(verdict({}).action, "remove");
  });

  test("하나라도 어긋나거나 모르면 남긴다", () => {
    for (const overrides of [
      { newest: NOW - STALE_AFTER_MS },
      { newest: null },
      { ignored: false },
      { ignored: null },
      { tracked: true },
      { tracked: null },
      { inUse: true },
      { inUse: null },
    ]) assert.equal(verdict(overrides).action, "keep", JSON.stringify(overrides));
  });
});

describe("worktree를 쓰는 프로세스", () => {
  const folder = path.resolve("/repo/.claude/worktrees/1-a");
  const row = (name, commandLine, cwd = null) => ({ name, commandLine, cwd });
  const inUse = (...rows) => isInUse(rows, folder);

  test("서버인데 작업 폴더를 읽지 못해 어디 것인지 모르면 모른다고 답한다", () => {
    assert.equal(inUse(row("node", "node next dev")), null);
    assert.equal(judgeBuildOutput({ newest: 0, ignored: true, tracked: false, inUse: null, now: NOW }).action, "keep");
  });

  test("그 안에서 도는 서버와 그 경로를 부른 서버를 센다", () => {
    assert.equal(inUse(row("node", "node next dev", path.join(folder, "apps/web"))), true);
    assert.equal(inUse(row("node", `node ${folder}/node_modules/next/dist/bin/next start`)), true);
    assert.equal(inUse(row("bun", "bun apps/web/fixture-server.ts", folder)), true);
  });

  test("빌드 중이거나 빌드 결과물을 내주는 명령도 센다", () => {
    assert.equal(inUse(row("node", "node pnpm.cjs --filter @eatbid/web build", folder)), true);
    assert.equal(inUse(row("node", "node .next/standalone/server.js", folder)), true);
    assert.equal(inUse(row("node", "node server.js", path.join(folder, "apps/web/.next/standalone"))), true);
    assert.equal(inUse(row("python", "python -m http.server --directory storybook-static", folder)), true);
  });

  test("다른 worktree의 서버, 셸, 서버가 아닌 도우미는 세지 않는다", () => {
    assert.equal(inUse(row("node", "node next dev", `${folder}0`)), false);
    assert.equal(inUse(row("node", `node ${folder}0/node_modules/next/dist/bin/next dev`, `${folder}0`)), false);
    assert.equal(inUse(row("bash", "bash -c 'ls apps/web/.next'", folder)), false);
    assert.equal(inUse(row("node", "node mcp-server/build/index.js", folder)), false);
  });
});

describe("빌드 결과물 지우기", () => {
  const root = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), "eatbid-builds-")));
  const main = path.join(root, "repo");
  const outside = path.join(root, "outside");
  const trees = path.join(main, ".claude/worktrees");
  const output = (tree, name = ".next") => path.join(trees, tree, "apps/web", name);
  after(() => rmSync(root, { recursive: true, force: true, maxRetries: 10 }));

  const git = (...args) => execFileSync("git", ["-C", main, "-c", "user.name=시험", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8", stdio: "pipe" });
  const write = (file, text = "x".repeat(10)) => {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, text);
  };
  /** 링크를 따라가지 않고 모두 열흘 전 것으로 돌린다. */
  const age = (folder) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const child = path.join(folder, entry.name);
      if (entry.isDirectory()) age(child);
      else if (!entry.isSymbolicLink()) utimesSync(child, new Date(NOW - 10 * 86_400_000), new Date(NOW - 10 * 86_400_000));
    }
    utimesSync(folder, new Date(NOW - 10 * 86_400_000), new Date(NOW - 10 * 86_400_000));
  };

  mkdirSync(main, { recursive: true });
  execFileSync("git", ["init", "--quiet", main]);
  write(path.join(main, ".gitignore"), ".next/\n.next-tracked/\nstorybook-static/\n.claude/\n");
  write(path.join(main, "apps/web/page.tsx"));
  write(path.join(main, "apps/web/.next-tracked/kept.js"));
  git("add", "--force", ".gitignore", "apps/web/page.tsx", "apps/web/.next-tracked/kept.js");
  git("commit", "--quiet", "--message", "시작");
  for (const tree of ["old", "fresh", "served", "linked-web"]) git("worktree", "add", "--quiet", "--detach", path.join(trees, tree));
  write(path.join(outside, "keep.txt"));
  write(path.join(outside, "web/.next/keep.js"));

  write(output("old", ".next/static/a.js"));
  write(output("old", "storybook-static/index.html"));
  write(output("old", ".next-plain/a.js"));
  symlinkSync(outside, output("old", ".next/link"), "junction");
  symlinkSync(outside, output("old", ".next-linked"), "junction");
  write(output("fresh", ".next/a.js"));
  write(output("served", ".next/a.js"));
  write(path.join(trees, "orphan/apps/web/.next/a.js"));
  write(path.join(main, "apps/web/.next/a.js"));
  rmSync(path.join(trees, "linked-web/apps/web"), { recursive: true, force: true });
  symlinkSync(path.join(outside, "web"), path.join(trees, "linked-web/apps/web"), "junction");
  for (const folder of [main, outside]) age(folder);
  write(output("fresh", ".next/new.js"));

  // 같은 worktree를 junction을 지나는 다른 표기로 한 번 더 넘긴다. 서버는 그 표기에서 돈다.
  const alias = path.join(root, "alias");
  symlinkSync(trees, alias, "junction");
  const worktrees = [
    ...git("worktree", "list", "--porcelain").split(/\r?\n/u).filter((line) => line.startsWith("worktree ")).map((line) => line.slice(9)),
    path.join(alias, "served"),
  ];
  const run = async (apply) => {
    const lines = [];
    const total = await reclaimBuildOutputs({
      main,
      worktrees,
      apply,
      say: (line) => lines.push(line),
      readTable: async () => [{ name: "node", commandLine: "node next dev", cwd: path.join(alias, "served/apps/web") }],
    });
    return { lines: lines.join("\n"), total };
  };

  test("목록 보기는 지울 것만 말하고 아무것도 지우지 않는다", async () => {
    const { lines, total } = await run(false);
    assert.match(lines, /지울 예정입니다: old — /u);
    assert.match(lines, /지울 예정입니다: orphan — \.next 1MB/u);
    assert.equal(total.count, 3, lines);
    for (const kept of [output("old"), output("old", "storybook-static"), path.join(trees, "orphan/apps/web/.next")]) assert.equal(existsSync(kept), true, kept);
  });

  test("오래된 것만 지우고 링크 너머, 추적 파일, 새것, 서버가 쓰는 것, 본 checkout은 남긴다", async () => {
    const { lines, total } = await run(true);
    assert.equal(total.count, 3, lines);
    assert.equal(existsSync(output("old")), false);
    assert.equal(existsSync(output("old", "storybook-static")), false);
    assert.equal(existsSync(path.join(trees, "orphan/apps/web/.next")), false);
    for (const kept of [
      path.join(outside, "keep.txt"),
      path.join(outside, "web/.next/keep.js"),
      output("old", ".next-tracked/kept.js"),
      output("old", ".next-plain/a.js"),
      output("old", ".next-linked/keep.txt"),
      output("fresh", ".next/a.js"),
      output("served", ".next/a.js"),
      path.join(main, "apps/web/.next/a.js"),
    ]) assert.equal(existsSync(kept), true, kept);
    // `.next-plain` 하나와, worktree 셋에 커밋된 `.next-tracked`다. git은 추적 파일이 있는 폴더를 무시 대상으로 답하지 않는다.
    assert.match(lines, /남김: 빌드 결과물 4개 — git이 무시하지 않음/u);
    assert.match(lines, /남김: 빌드 결과물 1개 — 3일 안에 바뀜/u);
    assert.match(lines, /남김: 빌드 결과물 1개 — 이 worktree에서 서버나 빌드가 도는 중/u);
  });
});

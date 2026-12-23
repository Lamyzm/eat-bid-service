import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { describe } from "node:test";
import { fileURLToPath } from "node:url";

import { locateRepository } from "../agent-workflow/runtime.mjs";
import { concurrentRunsFolder, joinConcurrentRuns } from "./concurrent-runs.mjs";
import { CHECKS, LOCAL_JOBS_LIMIT, parseArguments, resolveJobs, runChecks, selectChecks } from "./run-checks.mjs";

const repositoryRoot = fileURLToPath(new URL("../../", import.meta.url));
const driver = path.join(repositoryRoot, "tools", "architecture", "run-checks.mjs");

function runDriver(args, extraEnv = {}) {
  const env = { ...process.env, ...extraEnv };
  delete env.EATBID_CHANGED_PATHS;
  delete env.EATBID_CHANGED_BASE;
  return spawnSync(process.execPath, [driver, ...args], { cwd: repositoryRoot, encoding: "utf8", env });
}

test("검사 목록의 id는 유일하고 각 검사는 worker script나 child command 중 하나만 가진다", () => {
  const ids = CHECKS.map((check) => check.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const check of CHECKS) {
    assert.ok(Boolean(check.script) !== Boolean(check.command), check.id);
    assert.ok(check.scope.length > 0, check.id);
    assert.ok(check.weight >= 1, check.id);
  }
});

test("인자 해석은 pnpm이 넘기는 리터럴 --를 무시하고 알 수 없는 옵션은 거부한다", () => {
  assert.deepEqual(parseArguments(["--", "--changed", "--base", "origin/main"]), {
    changed: true,
    list: false,
    base: "origin/main",
    only: undefined,
    jobs: undefined,
  });
  assert.deepEqual([...parseArguments(["--only", "test-names,korean-comments"]).only], ["test-names", "korean-comments"]);
  assert.equal(parseArguments(["--jobs", "2"]).jobs, 2);
  assert.throws(() => parseArguments(["--write-baseline"]), /알 수 없는 옵션/u);
  assert.throws(() => parseArguments(["--jobs", "0"]), /--jobs/u);
  // 값이 빠진 --base는 자동 기준 탐색으로 강등되지 않고 실패한다.
  assert.throws(() => parseArguments(["--changed", "--base"]), /--base 옵션에는 값이 필요/u);
  assert.throws(() => parseArguments(["--base", "--changed"]), /--base 옵션에는 값이 필요/u);
  assert.throws(() => parseArguments(["--only"]), /--only 옵션에는 값이 필요/u);
});

test("동시 실행 수는 로컬에서 4개로 막고 CI에서는 코어를 다 쓰며 --jobs가 늘 이긴다", () => {
  const machine = { requested: undefined, checkCount: 28, parallelism: 12 };
  assert.equal(LOCAL_JOBS_LIMIT, 4);
  assert.equal(resolveJobs({ ...machine, ci: false }), 4);
  assert.equal(resolveJobs({ ...machine, ci: true }), 12);
  assert.equal(resolveJobs({ ...machine, requested: 8, ci: false }), 8);
  assert.equal(resolveJobs({ ...machine, requested: 1, ci: true }), 1);
  // 검사 수나 코어 수가 상한보다 적으면 그만큼만 쓰고, 고른 검사가 없어도 0이 되지 않는다.
  assert.equal(resolveJobs({ ...machine, checkCount: 2, ci: false }), 2);
  assert.equal(resolveJobs({ ...machine, parallelism: 2, ci: false }), 2);
  assert.equal(resolveJobs({ ...machine, checkCount: 0, ci: false }), 1);
});

test("여러 worktree가 함께 커밋하면 로컬 상한을 나눠 갖고, 몫이 모자라도 하나는 돌린다", () => {
  const machine = { requested: undefined, checkCount: 28, parallelism: 12, ci: false };
  assert.deepEqual([1, 2, 3, 4, 7].map((runs) => resolveJobs({ ...machine, runs })), [4, 2, 1, 1, 1]);
  assert.equal(resolveJobs({ ...machine, runs: 3, ci: true }), 12);
  assert.equal(resolveJobs({ ...machine, runs: 3, requested: 8 }), 8);
});

test("도는 동안 다른 커밋이 끼어들면 그 뒤에 시작하는 검사부터 줄이고, 끝나면 다시 늘린다", async () => {
  let runs = 1;
  const started = [];
  const finish = new Map();
  const check = (id) => ({ id, weight: 1, command: "" });
  const run = (item) => new Promise((resolve) => {
    started.push(item.id);
    finish.set(item.id, () => resolve({ check: item, status: 0, output: "", ms: 0 }));
  });
  const done = runChecks({ checks: ["가", "나", "다", "라", "마"].map(check), jobs: () => (runs === 1 ? 2 : 1), run });
  const settle = async (id) => {
    finish.get(id)();
    await new Promise((resolve) => setImmediate(resolve));
  };
  assert.deepEqual(started, ["가", "나"]);

  runs = 2;
  await settle("가");
  assert.deepEqual(started, ["가", "나"], "이미 하나가 돌고 있어 새로 시작하지 않는다");
  await settle("나");
  assert.deepEqual(started, ["가", "나", "다"]);

  runs = 1;
  await settle("다");
  assert.deepEqual(started, ["가", "나", "다", "라", "마"]);
  await settle("라");
  await settle("마");
  assert.equal((await done).length, 5);
});

test("명령으로 돌릴 때도 함께 도는 커밋 검사를 세어 몫을 줄이고, 끝나면 자기 표시를 지운다", (t) => {
  const folder = concurrentRunsFolder(locateRepository(repositoryRoot).commonDirectory);
  const other = joinConcurrentRuns(folder);
  t.after(() => other.leave());
  const result = runDriver(["--only", "stack-docs,db-erd,write-map"], { CI: "" });
  assert.equal(result.status, 0, result.stderr);
  // 이 컴퓨터의 다른 커밋이 더 돌고 있을 수 있어 정확한 수가 아니라 "혼자일 때의 3개보다 적음"을 본다.
  assert.match(result.stdout, /검사 3개를 동시 [12]개로 실행합니다\. 지금 다른 커밋 검사 \d+개가 함께 돌고 있습니다/u);
  assert.equal(existsSync(path.join(folder, String(result.pid))), false);
});

describe("커밋 hook", { skip: spawnSync("sh", ["-c", "exit 0"]).status !== 0 && "sh가 없는 셸입니다" }, () => {
  const hook = path.join(repositoryRoot, ".githooks", "pre-commit");
  const argumentsFor = (source) => {
    const root = mkdtempSync(path.join(tmpdir(), "eatbid-pre-commit-"));
    try {
      mkdirSync(path.join(root, "tools", "architecture"), { recursive: true });
      writeFileSync(path.join(root, "tools", "architecture", "run-checks.mjs"), `${source}\nconsole.log(process.argv.slice(2).join(" "));\n`);
      return spawnSync("sh", [hook], { cwd: root, encoding: "utf8" }).stdout.trim();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  };

  test("몫을 나눌 줄 아는 검사 실행기에는 수를 넘기지 않고, 모르는 옛 가지의 것에는 2개를 넘긴다", () => {
    assert.equal(argumentsFor("// ./concurrent-runs.mjs"), "--changed");
    assert.equal(argumentsFor("// 옛 실행기"), "--changed --jobs 2");
  });

  test("지금 가지의 검사 실행기는 몫을 나눌 줄 안다", () => {
    assert.match(readFileSync(driver, "utf8"), /concurrent-runs/u);
  });
});

test("변경 경로는 scope가 닿는 검사만 고르고 검사 도구가 바뀌면 전부 고른다", () => {
  const ids = (selection) => selection.selected.map((check) => check.id).sort();

  // 문서 위계 검사(docs)는 docs/**.md 전체를 보므로 문서 전용 검사와 함께 선택된다.
  assert.deepEqual(ids(selectChecks({ changedPaths: ["docs/architecture/stack/README.md"] })), ["docs", "stack-docs"]);
  assert.deepEqual(ids(selectChecks({ changedPaths: ["apps/web/src/shell/nav.tsx"] })), [
    "contract-client-exports",
    "decision-vocabulary",
    "http-operations",
    "import-depth",
    "korean-comments",
    "region-vocabulary",
    "semantic-values",
    "web-boundaries",
    "web-browser-floor",
    "web-copy",
  ]);
  // 상대 경로 import 깊이 검사는 별칭 해석기가 있는 패키지에만 붙는다(ADR 0047).
  assert.deepEqual(ids(selectChecks({ changedPaths: ["packages/db/src/schema/app/account.ts"] })), [
    "import-depth",
    "korean-comments",
    "region-vocabulary",
    "semantic-values",
  ]);
  assert.deepEqual(ids(selectChecks({ changedPaths: ["apps/dataplane/src/eatbid/cli.py"] })), [
    "contracts-python-models",
    "korean-comments",
    "python-semantic-values",
    "write-map",
  ]);
  assert.deepEqual(ids(selectChecks({ changedPaths: ["packages/db/drizzle/20260908180418_x/snapshot.json"] })), ["db-erd"]);
  assert.deepEqual(ids(selectChecks({ changedPaths: ["docs/architecture/ingestion-write-map.md"] })), ["docs", "write-map"]);
  assert.deepEqual(ids(selectChecks({ changedPaths: ["apps/server/src/app.test.ts"] })), [
    "http-operations",
    "korean-comments",
    "openapi-drift",
    "region-vocabulary",
    "semantic-values",
    "test-names",
  ]);
  // 서버 경계 검사는 서버 production 변경에 붙는다(Problem code 검사가 platform까지 본다). 시험 파일 변경은 고르지 않는다.
  assert.deepEqual(ids(selectChecks({ changedPaths: ["apps/server/src/modules/procurement/application/find-auction.ts"] })), [
    "http-operations",
    "korean-comments",
    "openapi-drift",
    "region-vocabulary",
    "semantic-values",
    "server-boundaries",
    "server-layers",
  ]);
  // 저장소 루트 README.md는 문서 지도의 대상이 아니라 어떤 검사도 고르지 않는다.
  // 계약 생성물이 바뀌면 생성물 drift와 응답 key 배포 호환을 함께 본다.
  assert.deepEqual(ids(selectChecks({ changedPaths: ["apps/server/openapi/openapi.json"] })), ["openapi-drift", "response-compatibility"]);
  assert.deepEqual(ids(selectChecks({ changedPaths: ["README.md"] })), []);
  assert.deepEqual(ids(selectChecks({ changedPaths: ["README.md", "docs/adr/0042.md"] })), ["docs"]);

  const tooling = selectChecks({ changedPaths: ["tools/quality/check-korean-comments.mjs"] });
  assert.equal(tooling.reason, "tooling");
  assert.equal(tooling.selected.length, CHECKS.length);
  assert.equal(selectChecks({ changedPaths: ["package.json"] }).reason, "tooling");
});

test("병렬 실행은 무거운 검사부터 시작하고 각 검사의 출력과 종료 코드를 따로 모은다", async () => {
  const order = [];
  const fast = { id: "fast", label: "빠른 검사", script: "tools/architecture/check-stack-docs.mjs", weight: 1, scope: [] };
  const broken = { id: "broken", label: "실패하는 검사", command: `${JSON.stringify(process.execPath)} -e "console.error('경계 위반'); process.exitCode = 3"`, weight: 5, scope: [] };
  const results = await runChecks({
    checks: [fast, broken],
    env: { ...process.env },
    jobs: () => 2,
    onResult: (result) => order.push(result.check.id),
  });

  const byId = new Map(results.map((result) => [result.check.id, result]));
  assert.equal(byId.get("fast").status, 0);
  assert.match(byId.get("fast").output, /passed/u);
  assert.equal(byId.get("broken").status, 3);
  assert.match(byId.get("broken").output, /경계 위반/u);
  assert.deepEqual(order.sort(), ["broken", "fast"]);
});

test("드라이버 CLI는 --list로 목록을 보이고 --only로 고른 검사의 실패를 종료 코드로 전한다", () => {
  const listed = runDriver(["--list"]);
  assert.equal(listed.status, 0, listed.stderr);
  for (const check of CHECKS) assert.match(listed.stdout, new RegExp(`^${check.id}\\b`, "mu"));

  const passed = runDriver(["--only", "stack-docs,web-runtime"]);
  assert.equal(passed.status, 0, `${passed.stdout}${passed.stderr}`);
  assert.match(passed.stdout, /architecture gate 통과: 통과 2개, 실패 0개/u);

  const emptyRoot = mkdtempSync(path.join(tmpdir(), "eatbid-run-checks-"));
  try {
    const failed = runDriver(["--only", "web-runtime"], { WEB_RUNTIME_ROOT: emptyRoot });
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /실패 web-runtime/u);
    assert.match(failed.stdout, /architecture gate 실패: 통과 0개, 실패 1개/u);
  } finally {
    rmSync(emptyRoot, { recursive: true, force: true });
  }

  const unknown = runDriver(["--only", "nope"]);
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /알 수 없는 검사 id/u);
});

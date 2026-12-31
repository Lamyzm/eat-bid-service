import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

import { ATOMIC_SUITES, FILE_SUITES, planShards, readSuiteFiles, shardCommands } from "./browser-shards.mjs";
import { parseShardLog, summarizeRuns } from "./browser-timings.mjs";

const { scripts } = JSON.parse(readFileSync(new URL("../../apps/web/package.json", import.meta.url), "utf8"));
const timings = JSON.parse(readFileSync(new URL("./browser-timings.json", import.meta.url), "utf8"));
const specFiles = readdirSync(new URL("../../apps/web/e2e/", import.meta.url)).filter((name) => name.endsWith(".spec.ts"));
const suiteFiles = readSuiteFiles(scripts);

const planned = (shards) =>
  shards.flatMap((shard) => Object.entries(shard.suites).flatMap(([suite, files]) => (files.length ? files.map((file) => `${suite}/${file}`) : [suite])));
const everything = (files) => [...Object.entries(files).flatMap(([suite, names]) => names.map((name) => `${suite}/${name}`)), ...ATOMIC_SUITES];

test("package.json에 적힌 모든 시험 파일과 통째 묶음이 어느 한 조각에서 정확히 한 번 돈다", () => {
  for (const total of [1, 4, 8, 12]) {
    assert.deepEqual(planned(planShards({ suiteFiles, timings, total })).sort(), everything(suiteFiles).sort(), `조각 ${total}개`);
  }
});

test("시간 기록이 없는 새 시험 파일도 반드시 어느 조각에 실린다", () => {
  const added = { ...suiteFiles, home: [...suiteFiles.home, "brand-new.spec.ts"] };
  const assigned = planned(planShards({ suiteFiles: added, timings, total: 8 }));
  assert.equal(assigned.filter((name) => name === "home/brand-new.spec.ts").length, 1);
});

test("같은 입력이면 조각마다 따로 계산해도 같은 계획이 나온다", () => {
  assert.deepEqual(planShards({ suiteFiles, timings, total: 8 }), planShards({ suiteFiles, timings, total: 8 }));
});

test("가장 긴 조각의 계획 시간은 가장 짧은 조각보다 3분 넘게 길지 않다", () => {
  const seconds = planShards({ suiteFiles, timings, total: 8 }).map((shard) => shard.seconds);
  assert.ok(Math.max(...seconds) - Math.min(...seconds) <= 180, seconds.join(", "));
});

test("목록의 파일 이름은 spec 파일 하나만 가리킨다 — 두 조각이 같은 파일을 겹쳐 돌지 않는다", () => {
  for (const file of Object.values(suiteFiles).flat()) {
    assert.deepEqual(specFiles.filter((name) => new RegExp(file, "u").test(name)), [file], file);
  }
});

test("묶음 명령에 파일 말고 다른 인자가 생기면 조용히 버리지 않고 실패한다", () => {
  assert.throws(() => readSuiteFiles({ ...scripts, "test:e2e:home": "playwright test home-screen.spec.ts --grep=달력" }), /test:e2e:home/u);
});

test("파일 묶음은 묶음별 산출물 폴더에 돌리고 통째 묶음은 package.json 명령을 그대로 부른다", () => {
  const commands = shardCommands({ suites: { guards: [], home: ["home-screen.spec.ts"] } });
  assert.deepEqual(commands, [
    { suite: "home", args: ["--filter", "@eatbid/web", "exec", "playwright", "test", "home-screen.spec.ts", "--output=test-results/home"] },
    { suite: "guards", args: ["--filter", "@eatbid/web", "test:e2e:guards"] },
  ]);
  assert.deepEqual([...FILE_SUITES, ...ATOMIC_SUITES].filter((suite) => !scripts[`test:e2e:${suite}`]), []);
});

test("조각 로그에서 시험 파일 시간은 다음 시험까지로, 통째 묶음 시간은 다음 표지까지로 잰다", () => {
  const line = (second, body) => `조각 1/8\tUNKNOWN STEP\t2026-12-30T23:00:${String(second).padStart(2, "0")}.0000000Z ${body}`;
  const log = [
    line(0, "##[group]Run node tools/agent-workflow/browser-shards.mjs run 1/8"),
    line(1, "##[group]브라우저 검증 home"),
    line(1, "browser-shards: home"),
    line(5, "[1/3] e2e/home-screen.spec.ts:10:5 › 하나"),
    line(8, "[2/3] e2e/home-screen.spec.ts:20:5 › 둘"),
    line(10, "[3/3] e2e/home-tiles.spec.ts:30:5 › 셋"),
    line(14, "  3 passed (9s)"),
    line(20, "browser-shards: guards"),
    line(25, "[1/1] e2e/screen-guards-pointer.spec.ts:1:1 › 넷"),
    line(50, "browser-shards: end"),
  ].join("\n");
  const { files, atomic } = parseShardLog(log);
  assert.deepEqual([...files], [["home-screen.spec.ts", 5], ["home-tiles.spec.ts", 4]]);
  assert.deepEqual([...atomic], [["guards", 30]]);
});

test("조각을 나누기 전 모양의 로그(`pnpm … test:e2e:<묶음>` 단계)도 읽는다", () => {
  const log = [
    "j\tUNKNOWN STEP\t2026-12-30T23:00:00.0000000Z ##[group]Run pnpm --filter @eatbid/web test:e2e:today --fully-parallel --shard=1/3",
    "j\tUNKNOWN STEP\t2026-12-30T23:00:10.0000000Z [1/1] e2e/tile-pick.spec.ts:10:5 › 하나",
    "j\tUNKNOWN STEP\t2026-12-30T23:00:13.0000000Z ##[group]Run pnpm --filter @eatbid/web test:e2e:guards",
    "j\tUNKNOWN STEP\t2026-12-30T23:00:43.0000000Z ##[group]Run actions/upload-artifact@x",
  ].join("\n");
  const { files, atomic } = parseShardLog(log);
  assert.deepEqual([...files], [["tile-pick.spec.ts", 3]]);
  assert.deepEqual([...atomic], [["guards", 30]]);
});

test("여러 회차의 기록은 조각 값을 합친 뒤 회차 사이 가운데값을 쓴다", () => {
  const run = (...seconds) => seconds.map((value) => ({ files: new Map([["a.spec.ts", value]]), atomic: new Map() }));
  assert.deepEqual(summarizeRuns([run(1, 2), run(10, 10), run(4, 4)]), { files: { "a.spec.ts": 8 }, suites: {} });
});

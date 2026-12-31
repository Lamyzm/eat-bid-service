/** @module 책임: CI의 브라우저 조각 로그에서 시험 파일마다 걸린 시간을 뽑아 조각 계획이 읽는 시간 기록을 다시 만든다. */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { ATOMIC_SUITES, FILE_SUITES, TIMINGS_PATH } from "./browser-shards.mjs";

const REPOSITORY = "Lamyzm/eat-bid-service";
const JOB_PREFIX = "프론트엔드 browser 조각";
const SUITES = [...FILE_SUITES, ...ATOMIC_SUITES];

// `gh run view --log`의 한 줄은 `job<TAB>step<TAB>시각 본문` 꼴이다.
const LINE = /(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+)Z (.*)$/u;
const GROUP = /##\[group\]Run (.*)$/u;
const TEST_START = /\[\d+\/\d+\] (?:\[[^\]]+\] › )?e2e\/([\w./-]+\.spec\.ts):/u;

/** 명령 줄이 어느 묶음인지 찾는다. 계획 실행기가 찍는 `browser-shards: <묶음>` 줄과 옛 `pnpm … test:e2e:<묶음>` 줄을 모두 읽는다. */
function suiteOf(body) {
  const marker = body.match(/^browser-shards: ([\w-]+)$/u) ?? body.match(/##\[group\]Run pnpm .*test:e2e:([\w-]+)/u);
  return marker && SUITES.includes(marker[1]) ? marker[1] : null;
}

/**
 * 조각 job 하나의 로그에서 시험 파일별 초와 통째 묶음의 초를 낸다. 시험 하나의 시간은 다음 시험이 시작한 시각까지다.
 * 마지막 시험과 통째 묶음은 다음 단계나 다음 묶음이 시작한 시각까지다.
 */
export function parseShardLog(text) {
  const files = new Map();
  const atomic = new Map();
  let suite = null;
  let suiteStartedAt = null;
  let test = null;
  const closeTest = (at) => {
    if (test) files.set(test.file, (files.get(test.file) ?? 0) + (at - test.startedAt) / 1000);
    test = null;
  };
  const closeSuite = (at) => {
    closeTest(at);
    if (suite && ATOMIC_SUITES.includes(suite)) atomic.set(suite, (atomic.get(suite) ?? 0) + (at - suiteStartedAt) / 1000);
    suite = null;
  };
  let lastAt = null;
  for (const raw of text.split(/\r?\n/u)) {
    const line = raw.match(LINE);
    if (!line) continue;
    const at = Date.parse(`${line[1]}Z`);
    const body = line[2];
    lastAt = at;
    const next = suiteOf(body);
    if (next && next !== suite) {
      closeSuite(at);
      suite = next;
      suiteStartedAt = at;
      continue;
    }
    if (GROUP.test(body) && !next) {
      closeSuite(at);
      continue;
    }
    // 통째 묶음 안에서 도는 Playwright의 시험 줄은 파일 시간으로 세지 않는다.
    if (!suite || ATOMIC_SUITES.includes(suite)) continue;
    const started = body.match(TEST_START);
    if (started) {
      closeTest(at);
      test = { file: started[1], startedAt: at };
    } else if (/^\s*\d+ (passed|failed|flaky|skipped)\b/u.test(body)) {
      closeTest(at);
    }
  }
  if (lastAt !== null) closeSuite(lastAt);
  return { files, atomic };
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/** 회차마다 조각들의 값을 합친 뒤 회차 사이의 가운데값을 초 단위 정수로 낸다. */
export function summarizeRuns(runs) {
  const collect = (key) => {
    const perName = new Map();
    for (const shards of runs) {
      const total = new Map();
      for (const shard of shards) {
        for (const [name, seconds] of shard[key]) total.set(name, (total.get(name) ?? 0) + seconds);
      }
      for (const [name, seconds] of total) perName.set(name, [...(perName.get(name) ?? []), seconds]);
    }
    return Object.fromEntries(
      [...perName].sort(([a], [b]) => a.localeCompare(b, "en")).map(([name, values]) => [name, Math.max(1, Math.round(median(values)))]),
    );
  };
  return { files: collect("files"), suites: collect("atomic") };
}

const gh = (...args) => execFileSync("gh", [...args, "--repo", REPOSITORY], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

/** CLI: `node tools/agent-workflow/browser-timings.mjs <run id> [<run id> …]`. 모두 통과한 회차만 넣는다. */
function main() {
  const runIds = process.argv.slice(2);
  if (runIds.length === 0) throw new Error("시간을 읽을 CI 회차의 run id를 하나 이상 넣는다.");
  const runs = runIds.map((runId) => {
    const { jobs } = JSON.parse(gh("run", "view", runId, "--json", "jobs"));
    const shards = jobs.filter((job) => job.name.startsWith(JOB_PREFIX));
    const failed = shards.filter((job) => job.conclusion !== "success");
    if (shards.length === 0 || failed.length > 0) throw new Error(`회차 ${runId}에는 통과한 브라우저 조각이 모두 있어야 한다.`);
    return shards.map((job) => parseShardLog(gh("run", "view", "--job", String(job.databaseId), "--log")));
  });
  const previous = JSON.parse(readFileSync(TIMINGS_PATH, "utf8"));
  writeFileSync(TIMINGS_PATH, `${JSON.stringify({ ...previous, measuredRuns: runIds, ...summarizeRuns(runs) }, null, 2)}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();

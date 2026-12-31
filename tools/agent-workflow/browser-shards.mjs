/** @module 책임: 브라우저 시험을 걸린 시간이 비슷한 조각으로 나누는 계획과, CI 조각 하나가 자기 몫을 돌리는 순서를 정한다. */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

/** 시험 파일 단위로 나누는 묶음이다. 파일 목록의 원천은 `apps/web/package.json`의 `test:e2e:<묶음>` 명령이다. */
export const FILE_SUITES = ["foundation", "decision", "today", "home"];
/**
 * 통째로 한 조각에 싣는 묶음이다. 자기 config와 수명주기(프로덕션 build·일회용 DB·Nest)를 갖고 있어 파일로 쪼개면
 * 조각마다 그 준비를 다시 치른다. package.json의 명령을 그대로 부른다.
 */
export const ATOMIC_SUITES = ["guards", "cache", "auth", "first-visit"];

export const TIMINGS_PATH = fileURLToPath(new URL("./browser-timings.json", import.meta.url));
const PACKAGE_PATH = fileURLToPath(new URL("../../apps/web/package.json", import.meta.url));

/**
 * `test:e2e:<묶음>` 명령에서 시험 파일 이름을 읽는다. 명령에 파일 말고 다른 인자가 생기면 조각 실행이 그 인자를 조용히
 * 버리게 되므로 실패한다.
 */
export function readSuiteFiles(scripts) {
  return Object.fromEntries(
    FILE_SUITES.map((suite) => {
      const command = scripts[`test:e2e:${suite}`] ?? "";
      const [runner, verb, ...files] = command.split(/\s+/u);
      if (runner !== "playwright" || verb !== "test" || files.length === 0 || files.some((file) => !/^[\w-]+(\.[\w-]+)*\.spec\.ts$/u.test(file))) {
        throw new Error(`test:e2e:${suite}는 \`playwright test <파일>…\` 꼴이어야 한다: ${command}`);
      }
      return [suite, files];
    }),
  );
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length === 0 ? 60 : sorted[Math.floor(sorted.length / 2)];
};

/**
 * 걸린 시간이 긴 것부터 가장 가벼운 조각에 싣는다. 같은 입력이면 조각마다 따로 계산해도 같은 계획이 나와야 하므로
 * 동점은 이름과 조각 번호로 가른다. 시간 기록이 없는 파일은 아는 파일의 가운데값으로 치며, 목록에 있는 한 반드시 실린다.
 * 파일 묶음은 조각마다 서버를 새로 띄우고 첫 화면을 컴파일하므로, 그 조각에 없던 묶음을 더하면 준비 시간을 더한다.
 */
export function planShards({ suiteFiles, timings, total }) {
  if (!Number.isInteger(total) || total < 1) throw new Error(`조각 수가 올바르지 않다: ${total}`);
  const unknown = median(Object.values(timings.files));
  const items = [
    ...Object.entries(suiteFiles).flatMap(([suite, files]) =>
      files.map((file) => ({ suite, file, seconds: timings.files[file] ?? unknown })),
    ),
    ...ATOMIC_SUITES.map((suite) => ({ suite, file: null, seconds: timings.suites[suite] ?? unknown })),
  ].sort((a, b) => b.seconds - a.seconds || `${a.suite}/${a.file}`.localeCompare(`${b.suite}/${b.file}`, "en"));

  const shards = Array.from({ length: total }, () => ({ seconds: 0, suites: {} }));
  for (const item of items) {
    const costIn = (shard) => item.seconds + (item.file !== null && !(item.suite in shard.suites) ? timings.suiteStartSeconds : 0);
    const target = shards.reduce((best, shard) => (shard.seconds + costIn(shard) < best.seconds + costIn(best) ? shard : best));
    target.seconds += costIn(target);
    target.suites[item.suite] ??= [];
    if (item.file !== null) target.suites[item.suite].push(item.file);
  }
  for (const shard of shards) for (const files of Object.values(shard.suites)) files.sort();
  return shards;
}

/** 조각 하나가 돌릴 명령 목록이다. 묶음 순서는 고정이고, 산출물 폴더는 묶음마다 달라 앞 묶음이 남긴 실패 증거가 지워지지 않는다. */
export function shardCommands(shard, { list = false } = {}) {
  const web = ["--filter", "@eatbid/web"];
  return [...FILE_SUITES, ...ATOMIC_SUITES]
    .filter((suite) => suite in shard.suites)
    .map((suite) => {
      if (FILE_SUITES.includes(suite)) {
        const extra = list ? ["--list"] : [`--output=test-results/${suite}`];
        return { suite, args: [...web, "exec", "playwright", "test", ...shard.suites[suite], ...extra] };
      }
      return { suite, args: [...web, `test:e2e:${suite}`] };
    });
}

function pnpm(args) {
  return spawnSync("pnpm", args, { stdio: "inherit", shell: process.platform === "win32" }).status === 0;
}

function loadPlan(total) {
  const { scripts } = JSON.parse(readFileSync(PACKAGE_PATH, "utf8"));
  const timings = JSON.parse(readFileSync(TIMINGS_PATH, "utf8"));
  return planShards({ suiteFiles: readSuiteFiles(scripts), timings, total });
}

/**
 * 조각의 묶음을 차례로 돌린다. 앞 묶음이 실패해도 뒤 묶음을 돌린다 — 실패를 한 회차에 하나씩만 드러내면 고칠 때마다
 * 한 회차가 더 든다. `browser-shards: <묶음>` 줄은 시간 기록 도구(browser-timings.mjs)가 읽는 표지다.
 */
function runShard(shard) {
  const commands = shardCommands(shard);
  // 파일 묶음은 playwright를 직접 부르므로 package.json의 pretest 빌드가 돌지 않는다. 한 번만 먼저 돌린다.
  if (commands.some(({ suite }) => FILE_SUITES.includes(suite)) && !pnpm(["--filter", "@eatbid/web", "run", "pretest:e2e:foundation"])) {
    return false;
  }
  const failed = [];
  for (const { suite, args } of commands) {
    console.log(`::group::브라우저 검증 ${suite}`);
    console.log(`browser-shards: ${suite}`);
    if (!pnpm(args)) failed.push(suite);
    console.log("::endgroup::");
  }
  console.log("browser-shards: end");
  if (failed.length > 0) console.log(`실패한 브라우저 검증 묶음: ${failed.join(", ")}`);
  return failed.length === 0;
}

/**
 * CLI. `run <i>/<N>`은 i번째 조각을 돌리고, `list <i>/<N>`은 그 조각의 파일 묶음 시험 목록만 찍으며,
 * `plan <N>`은 조각별 예상 시간과 내용을 찍는다.
 */
function main() {
  const [mode, spec] = process.argv.slice(2);
  if (mode === "plan") {
    for (const [index, shard] of loadPlan(Number(spec)).entries()) {
      console.log(`조각 ${index + 1}: ${Math.round(shard.seconds)}초`);
      for (const [suite, files] of Object.entries(shard.suites)) console.log(`  ${suite}: ${files.join(" ") || "(통째)"}`);
    }
    return;
  }
  const match = spec?.match(/^(\d+)\/(\d+)$/u);
  if ((mode !== "run" && mode !== "list") || !match || Number(match[1]) < 1 || Number(match[1]) > Number(match[2])) {
    throw new Error("사용법: browser-shards.mjs run|list <조각>/<조각 수> | plan <조각 수>");
  }
  const shard = loadPlan(Number(match[2]))[Number(match[1]) - 1];
  if (mode === "list") {
    const commands = shardCommands(shard, { list: true }).filter(({ suite }) => FILE_SUITES.includes(suite));
    if (!commands.every(({ args }) => pnpm(args))) process.exitCode = 1;
    return;
  }
  if (!runShard(shard)) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();

/** @module 책임: 운영 로그 저장소에서 서버 요청 기록을 읽기 전용으로 세어 operation마다 목표·직전 버전과 견준 속도표(`pnpm ops:speed`)를 낸다. */
import { spawnSync } from "node:child_process";
import { parseArgs } from "node:util";

import { buildSpeedReport, chooseBuilds, parseSqlTable, renderSpeedReport, selectOperations } from "./speed-table.mjs";

// contracts의 source는 확장자 없는 import라 Node가 읽지 못한다. 그래서 이 파일은 bun으로 돌고(package.json), 셈은 Node 시험이 읽는 옆 파일에 있다.
const contracts = (file) => import(new URL(`../../packages/contracts/src/${file}`, import.meta.url).href);
const { publicHttpOperationRegistry } = await contracts("api/registry.ts");
const { effectiveOperationBudget, operationBudgetTiers } = await contracts("operations/operation-budgets.ts");

/**
 * 로그 저장소의 자격은 root 하나뿐이라 이 PC로 꺼내지 않는다. 파드에 셸이 없어, 저장소 실행 파일의 `sql` 하위 명령을 그 파드 안에서 부른다.
 * 자격은 파드가 이미 가진 환경 값을 쓰고, 이 PC로는 센 결과만 온다. 이 명령은 `_search`(읽기) API 하나만 부른다.
 * 보기 전용 문맥(`eatbid-prod-read`)에는 파드 안 실행이 없어, 이 명령만 `eatbid-prod`를 쓴다(ADR 0154).
 */
const EXEC = ["--context", "eatbid-prod", "-n", "eatbid", "exec", "openobserve-0", "-c", "openobserve-standalone", "--", "/openobserve", "sql"];
/** 하위 명령은 `ZO_BASE_URI`(openobserve.application.yaml)를 주소에 붙이지 않아 404를 받는다. 조직 이름 자리로 그 아래 경로를 가리킨다. */
const ORGANIZATION = "../internal/o2/api/default";
/** 하위 명령이 한 번에 내주는 최대 행 수다. 꽉 차면 잘린 것으로 보고 멈춘다. */
const MAX_ROWS = 1000;
/** 3일 질의 하나가 12초쯤 걸린다(2026-12-31 실측). 더 길면 1분 안에 끝나지 않고 한 노드의 저장소를 오래 쓴다. */
const PERIODS = ["1h", "3h", "6h", "12h", "1d", "2d", "3d"];
const DEADLINE_MS = 55_000;
const startedAt = performance.now();

function search(sql, since) {
  const remaining = Math.floor(DEADLINE_MS - (performance.now() - startedAt));
  if (remaining <= 0) throw new Error("1분 안에 끝내지 못했습니다. --since를 줄이세요");
  const result = spawnSync("kubectl", [...EXEC, "-o", ORGANIZATION, "-t", since, "-l", String(MAX_ROWS), "-e", sql], {
    encoding: "utf8",
    windowsHide: true,
    timeout: remaining,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error?.code === "ETIMEDOUT") throw new Error("로그 저장소가 시간 안에 답하지 않았습니다. --since를 줄이세요");
  if (result.error) throw new Error(`kubectl을 실행하지 못했습니다: ${result.error.message}`);
  if (result.status !== 0) {
    // 설정 파일이 없다는 줄은 정상 실행에도 늘 나온다. 이유로 보이지 않게 뺀다.
    const reason = result.stderr.split(/\r?\n/u).find((line) => line.trim() !== "" && !line.includes("config::config")) ?? "이유 없음";
    throw new Error(`로그 저장소를 읽지 못했습니다: ${reason.slice(0, 300)}`);
  }
  const rows = parseSqlTable(result.stdout);
  if (rows.length >= MAX_ROWS) throw new Error(`결과가 ${MAX_ROWS}행에서 잘렸습니다. --since나 --build로 좁히세요`);
  return rows;
}

const listBuilds = (since) =>
  search("SELECT buildsha AS build, MIN(_timestamp) AS first_seen FROM k8s WHERE event = 'request_completed' GROUP BY buildsha ORDER BY first_seen DESC", since)
    .map((row) => row.build)
    .filter((sha) => /^[0-9a-f]{40}$/u.test(sha ?? ""));

/** 백분위는 nearest-rank(`순위 ≥ n × 비율`인 가장 빠른 값)다. 근사 함수를 쓰지 않아 원본을 손으로 센 값과 같다. */
function statisticsSql({ current, previous }) {
  const all = current === "all";
  const build = all ? "'all'" : "buildsha";
  const filter = all ? "" : ` AND buildsha IN (${[current, previous].filter(Boolean).map((sha) => `'${sha}'`).join(", ")})`;
  const group = all ? "method, route" : "method, route, buildsha";
  return `WITH r AS (SELECT method, route, ${build} AS build, status, durationms, sqlstatements,
      ROW_NUMBER() OVER (PARTITION BY ${group} ORDER BY durationms) AS i, COUNT(*) OVER (PARTITION BY ${group}) AS c
    FROM k8s WHERE event = 'request_completed'${filter})
    SELECT method, route, build, COUNT(*) AS n, MIN(CASE WHEN i * 100 >= c * 50 THEN durationms END) AS p50,
      MIN(CASE WHEN i * 100 >= c * 95 THEN durationms END) AS p95, MAX(sqlstatements) AS maxsql,
      SUM(CASE WHEN status LIKE '5%' THEN 1 ELSE 0 END) AS errors
    FROM r GROUP BY method, route, build`;
}

function run() {
  const { values } = parseArgs({
    args: process.argv.slice(2).filter((arg) => arg !== "--"),
    options: { since: { type: "string" }, build: { type: "string" }, over: { type: "boolean" }, limit: { type: "string" }, json: { type: "boolean" } },
  });
  if (values.since !== undefined && !PERIODS.includes(values.since)) throw new Error(`--since는 ${PERIODS.join(", ")} 가운데 하나입니다`);
  const limit = values.limit === undefined ? undefined : Number(values.limit);
  if (limit !== undefined && !(Number.isSafeInteger(limit) && limit > 0)) throw new Error("--limit은 1 이상의 정수입니다");

  let since = values.since ?? "1d";
  let chosen = { current: "all", previous: null };
  if (values.build !== "all") {
    let builds = listBuilds(since);
    // 하루 넘게 배포가 없었으면 직전 버전이 기간 밖에 있다. 기간을 고르지 않았을 때만 넓힌다.
    if (builds.length < 2 && values.since === undefined) builds = listBuilds((since = "3d"));
    chosen = chooseBuilds(builds, values.build);
  }
  const operations = publicHttpOperationRegistry.map(({ operationId, method, path }) => {
    const { tier } = effectiveOperationBudget(operationId);
    return { operationId, method, path, tier, targetMs: operationBudgetTiers[tier].serverP95 };
  });
  const rows = chosen.current === null ? [] : search(statisticsSql(chosen), since);
  const report = selectOperations(buildSpeedReport(rows, operations, chosen), { over: values.over, limit });
  const context = { ...chosen, since };
  process.stdout.write(values.json ? `${JSON.stringify({ ...context, ...report }, null, 2)}\n` : renderSpeedReport(report, context));
}

try {
  run();
} catch (error) {
  process.stderr.write(`ops:speed 실패: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}

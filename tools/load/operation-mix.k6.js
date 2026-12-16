/**
 * @module 책임: 성수기 평일 오전 동시 1,000명 모형(mix.mjs)대로 서버 API를 두드리고, operation마다 p95를 contracts 등급 기준과
 * 맞대 보고한다(ADR 0125 결정 5). 요청 경로·세션 쿠키·기준은 `apps/server/fixtures/load/load-plan.ts`가 만든 plan.json에서 읽는다 —
 * 이 파일은 경로를 손으로 적지 않는다(AGENTS 19).
 *
 * 운영에 돌리지 않는다. BASE_URL이 운영 도메인이면 시작하지 않는다.
 *
 * 환경: BASE_URL(서버 origin), PLAN_FILE(plan.json), LOAD_SCALE(모형 대비 배수, 기본 2 = 몰림), DURATION(기본 10m),
 *       COOKIE_NAME(기본 better-auth.session_token), SUMMARY_FILE(결과 JSON 경로).
 */
import http from "k6/http";
import { check } from "k6";
import exec from "k6/execution";
import { SharedArray } from "k6/data";

import { commonCalls, extensionCalls, screenRates, webScreens } from "./mix.mjs";

const baseUrl = __ENV.BASE_URL;
if (!baseUrl) throw new Error("BASE_URL이 필요하다");
if (/eatbid\.net/.test(baseUrl)) throw new Error("운영 도메인에는 부하 시험을 걸지 않는다");
// plan.json은 계정 수에 비례해 크다. VU마다 따로 읽으면 메모리가 VU 수만큼 늘어나므로(1,000 VU에서 수 GB) 한 벌을 나눠 쓴다.
const planFile = __ENV.PLAN_FILE ?? "plan.json";
const plan = new SharedArray("plan", () => [JSON.parse(open(planFile))])[0];
const scale = Number(__ENV.LOAD_SCALE ?? "2");
const duration = __ENV.DURATION ?? "10m";
const cookieName = __ENV.COOKIE_NAME ?? "better-auth.session_token";
const rates = screenRates();

// ONLY=opA,opB이면 화면 섞임 대신 고른 operation만 계정을 돌아가며 부른다. 고치기 전후 한 operation의 p95를 같은 조건에서 맞댈 때 쓴다.
const only = (__ENV.ONLY ?? "").split(",").map((name) => name.trim()).filter((name) => name !== "");
const measured = new Set(only.length > 0 ? only : [...commonCalls, ...extensionCalls, ...webScreens.flatMap((screen) => screen.calls)]);
const thresholds = { http_req_failed: ["rate<0.001"] };
for (const operationId of measured) {
  const budget = plan.budgets[operationId];
  if (!budget) throw new Error(`성능 기준이 없는 operation: ${operationId}`);
  thresholds[`http_req_duration{operation:${operationId}}`] = [`p(95)<${budget.p95Milliseconds}`];
}

export const options = {
  discardResponseBodies: true,
  thresholds,
  scenarios: only.length > 0 ? {
    only: {
      executor: "constant-arrival-rate",
      exec: "onlyOperations",
      rate: Number(__ENV.ONLY_RATE ?? "10"),
      timeUnit: "1s",
      duration,
      preAllocatedVUs: 20,
      maxVUs: 400,
    },
  } : {
    web: {
      executor: "constant-arrival-rate",
      exec: "webScreen",
      rate: Math.max(1, Math.round(rates.web * scale)),
      timeUnit: "1s",
      duration,
      preAllocatedVUs: 200,
      maxVUs: 2000,
    },
    extension: {
      executor: "constant-arrival-rate",
      exec: "extensionLookup",
      rate: Math.max(1, Math.round(rates.extension * scale)),
      timeUnit: "1s",
      duration,
      preAllocatedVUs: 20,
      maxVUs: 400,
    },
  },
};

function accountFor(iteration) {
  return plan.accounts[iteration % plan.accounts.length];
}

function requestOf(account, operationId) {
  const planned = account.requests[operationId];
  if (!planned) return null;
  const params = {
    headers: { cookie: `${cookieName}=${account.cookie}`, "content-type": "application/json", origin: __ENV.ORIGIN ?? "http://localhost:3000" },
    tags: { operation: operationId },
  };
  return [planned.method, `${baseUrl}${planned.path}`, planned.body === undefined ? null : JSON.stringify(planned.body), params];
}

/** 화면 하나는 서버 렌더처럼 공통 호출과 화면 몫 호출을 한꺼번에 보낸다. */
function fire(account, operationIds) {
  const batch = operationIds.map((operationId) => requestOf(account, operationId)).filter((request) => request !== null);
  const responses = http.batch(batch);
  for (const response of responses) check(response, { "2xx": (r) => r.status >= 200 && r.status < 300 });
}

function pickScreen() {
  let draw = Math.random();
  for (const screen of webScreens) {
    draw -= screen.share;
    if (draw <= 0) return screen;
  }
  return webScreens[webScreens.length - 1];
}

export function webScreen() {
  const account = accountFor(exec.scenario.iterationInTest);
  fire(account, [...commonCalls, ...pickScreen().calls]);
}

export function onlyOperations() {
  fire(accountFor(exec.scenario.iterationInTest), only);
}

export function extensionLookup() {
  const account = accountFor(exec.scenario.iterationInTest + 7);
  fire(account, extensionCalls);
}

/** operation마다 p95·요청 수·기준·판정을 JSON과 표로 남긴다. 기준을 넘어도 배포를 막지 않는다 — 경보다(ADR 0125 결정 5). */
export function handleSummary(data) {
  const rows = [];
  for (const operationId of [...measured].sort()) {
    const metric = data.metrics[`http_req_duration{operation:${operationId}}`];
    if (!metric) continue;
    const budget = plan.budgets[operationId];
    const p95 = metric.values["p(95)"];
    rows.push({ operationId, tier: budget.tier, p95Milliseconds: Math.round(p95), budgetMilliseconds: budget.p95Milliseconds, ok: p95 < budget.p95Milliseconds });
  }
  const result = {
    planNow: plan.now,
    scale,
    duration,
    requests: data.metrics.http_reqs?.values.count ?? 0,
    rps: data.metrics.http_reqs?.values.rate ?? 0,
    failedRate: data.metrics.http_req_failed?.values.rate ?? 0,
    operations: rows,
  };
  const table = [
    `요청 ${result.requests}개, ${result.rps.toFixed(1)} rps, 실패율 ${(result.failedRate * 100).toFixed(2)}%`,
    ...rows.map((row) => `${row.ok ? "통과" : "넘음"} ${row.operationId.padEnd(32)} ${row.tier.padEnd(9)} p95 ${String(row.p95Milliseconds).padStart(6)}ms / 기준 ${row.budgetMilliseconds}ms`),
  ].join("\n");
  return { stdout: `${table}\n`, [__ENV.SUMMARY_FILE ?? "load-summary.json"]: JSON.stringify(result, null, 2) };
}

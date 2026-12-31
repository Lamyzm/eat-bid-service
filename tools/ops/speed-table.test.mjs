import assert from "node:assert/strict";
import test from "node:test";

import { buildSpeedReport, chooseBuilds, parseSqlTable, renderSpeedReport, selectOperations } from "./speed-table.mjs";

const NOW = "a".repeat(40);
const BEFORE = "b".repeat(40);
const OPERATIONS = [
  { operationId: "findAuction", method: "get", path: "/api/v1/auctions/{auctionId}", tier: "detail", targetMs: 500 },
  { operationId: "listOpenAuctions", method: "get", path: "/api/v1/auctions", tier: "list", targetMs: 300 },
  { operationId: "healthLive", method: "get", path: "/health/live", tier: "probe", targetMs: 50 },
];
const row = (route, build, n, p95, extra = {}) => ({ method: "GET", route, build, n, p50: 10, p95, maxsql: 3, errors: 0, ...extra });
const report = (rows, builds = { current: NOW, previous: BEFORE }) => buildSpeedReport(rows, OPERATIONS, builds);

test("경로 인자의 표기가 달라도 같은 operation으로 잇고 목표와 직전 버전을 견준다", () => {
  const [entry] = report([row("/api/v1/auctions/:auctionId", NOW, 40, 620), row("/api/v1/auctions/:auctionId", BEFORE, 30, 480)]).operations;
  assert.equal(entry.operationId, "findAuction");
  assert.equal(entry.verdict, "over");
  assert.equal(entry.previous.p95Ms, 480);
  assert.equal(entry.p95ChangeMs, 140);
});

test("p95가 목표와 같으면 넘은 것이 아니다", () => {
  assert.equal(report([row("/api/v1/auctions", NOW, 20, 300)]).operations[0].verdict, "within");
});

test("표본이 모자라면 판정과 차이를 내지 않고 판정한 것 뒤에 둔다", () => {
  const { operations } = report([
    row("/api/v1/auctions/:auctionId", NOW, 19, 9000),
    row("/api/v1/auctions/:auctionId", BEFORE, 500, 100),
    row("/api/v1/auctions", NOW, 20, 30),
    row("/api/v1/auctions", BEFORE, 19, 10),
  ]);
  assert.deepEqual(operations.map((entry) => [entry.operationId, entry.verdict, entry.p95ChangeMs]), [
    ["listOpenAuctions", "within", null],
    ["findAuction", "too_few", null],
  ]);
});

test("모르는 경로는 버리지 않고 건강 검사는 표에서 뺀다", () => {
  const result = report([row("unmatched", NOW, 50, 5), row("/health/live", NOW, 900, 1), row("/api/v1/auctions", NOW, 50, 5)]);
  assert.deepEqual(result.operations.map((entry) => entry.operationId), ["listOpenAuctions"]);
  assert.deepEqual(result.unknownRoutes.map((entry) => [entry.route, entry.verdict]), [["GET unmatched", "no_target"]]);
  assert.deepEqual(result.health.map((entry) => entry.operationId), ["healthLive"]);
  assert.match(renderSpeedReport(result, { current: NOW, previous: BEFORE, since: "1d" }), /이름을 찾지 못한 경로\n.*\nGET unmatched/u);
});

test("버전이 하나뿐이면 직전 칸을 비우고 표를 낸다", () => {
  const builds = chooseBuilds([NOW], undefined);
  assert.deepEqual(builds, { current: NOW, previous: null });
  const result = report([row("/api/v1/auctions", NOW, 50, 5)], builds);
  assert.equal(result.operations[0].previous, null);
  assert.match(renderSpeedReport(result, { ...builds, since: "1d" }), /직전 없음/u);
});

test("기간 안에 기록이 없으면 빈 표를 낸다", () => {
  assert.deepEqual(parseSqlTable("total: 0, scan size: 0, took: 3 ms\n"), []);
  const builds = chooseBuilds([], undefined);
  assert.deepEqual(builds, { current: null, previous: null });
  assert.match(renderSpeedReport(report([], builds), { ...builds, since: "1h" }), /요청이 없습니다/u);
});

test("버전은 앞자리로 고르고 하나로 정해지지 않으면 멈춘다", () => {
  assert.deepEqual(chooseBuilds([NOW, BEFORE], "bbbb"), { current: BEFORE, previous: null });
  assert.deepEqual(chooseBuilds([NOW, BEFORE], "bbbb,aaaa"), { current: BEFORE, previous: NOW });
  assert.deepEqual(chooseBuilds([NOW, BEFORE], "all"), { current: "all", previous: null });
  assert.throws(() => chooseBuilds([NOW, BEFORE], "cccc"), /찾지 못했습니다/u);
  assert.throws(() => chooseBuilds([NOW, BEFORE], ""), /찾지 못했습니다/u);
});

test("저장소가 찍은 표를 값으로 읽고 표가 아니면 실패한다", () => {
  const output = '+---+\n| maxsql | n  | route              |\n+---+\n| 3      | 12 | "/api/v1/auctions" |\n+---+\n|        | 1  | "unmatched"        |\n+---+\ntotal: 2, scan size: 1 MB, took: 1 ms\n';
  assert.deepEqual(parseSqlTable(output), [{ maxsql: 3, n: 12, route: "/api/v1/auctions" }, { maxsql: null, n: 1, route: "unmatched" }]);
  assert.throws(() => parseSqlTable("command sql execute successfully\n"), /표를 찾지 못했습니다/u);
});

test("목표를 넘은 것만 남기거나 앞에서 몇 개만 남긴다", () => {
  const result = report([row("/api/v1/auctions/:auctionId", NOW, 40, 620), row("/api/v1/auctions", NOW, 40, 20)]);
  assert.deepEqual(selectOperations(result, { over: true }).operations.map((entry) => entry.operationId), ["findAuction"]);
  assert.equal(selectOperations(result, { limit: 1 }).operations.length, 1);
});

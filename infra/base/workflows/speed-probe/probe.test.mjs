import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { EMPTY_HISTORY } from "./judge.mjs";
import { authorizationOf, collect, cookieOf, errorLine, pathShape, pathsOf, pickSamples, readHistory, SCREENS } from "./probe.mjs";

const WORKSPACE = new URL("../../../../apps/web/src/app/(workspace)/", import.meta.url);
const NOW = Date.parse("2027-01-02T03:00:00Z");
const notice = (auctionAttemptId, organizationId, closesAt) => ({
  auctionAttemptId,
  organization: organizationId === null ? null : { organizationId, label: "이름", type: "school" },
  closesAt,
});

test("API 경로에서 번호를 지워 어느 API인지만 남긴다", () => {
  assert.equal(pathShape("/api/v1/auctions/4821/roster"), "/api/v1/auctions/{id}/roster");
  assert.equal(pathShape("/api/v1/opening-days/2027-01-02"), "/api/v1/opening-days/{id}");
  assert.equal(pathShape("/api/v1/firms/%EC%83%81%ED%98%B8"), "/api/v1/firms/{id}");
  assert.equal(pathShape("/api/v1/me/bid-board"), "/api/v1/me/bid-board");
});

test("표본은 마감이 가장 많이 남은 공고와 열린 공고가 가장 많은 기관이고, 한 시간 안에 마감하는 공고는 쓰지 않는다", () => {
  const picked = pickSamples(
    [
      notice("1", "70", "2027-01-02T03:30:00Z"),
      notice("2", "71", "2027-01-03T01:00:00Z"),
      notice("3", null, "2027-01-04T01:00:00Z"),
      notice("4", "71", "2027-01-05T01:00:00Z"),
      notice("5", "70", "2027-01-06T01:00:00Z"),
      notice("6", "72", null),
    ],
    NOW,
  );
  assert.deepEqual(picked, { auctionId: "5", organizationId: "71" });
});

test("열린 공고가 없으면 공고 상세와 학교는 재지 못했다고 적고 나머지 화면만 잰다", () => {
  const without = pathsOf(SCREENS, pickSamples([], NOW));
  assert.deepEqual(without.paths.map(({ screen }) => screen), ["home", "results", "work"]);
  assert.deepEqual(without.unmeasured, [
    { screen: "auction", label: "공고 상세", reason: "no-sample" },
    { screen: "organization", label: "학교", reason: "no-sample" },
  ]);
  const withSamples = pathsOf(SCREENS, { auctionId: "5", organizationId: "71" });
  assert.deepEqual(withSamples.paths.map((screen) => screen.path).slice(-2), ["/auctions/5", "/organizations/71"]);
  assert.deepEqual(withSamples.unmeasured, []);
});

test("칸을 찾지 못한 바퀴가 하나라도 있거나 바퀴마다 다른 칸이 열리면 시간을 적지 않고 재지 못했다고 적는다", () => {
  const opened = (bodyMilliseconds, tile) => ({ screen: "home", label: "홈", kind: "tile", tile, bodyMilliseconds, rows: 3, reads: [] });
  for (const laps of [[opened(200, "clock"), opened(null, undefined)], [opened(200, "clock"), opened(210, "results")], [opened(null, undefined)]])
    assert.deepEqual(collect(laps), { measures: [], unmeasured: [{ screen: "home", label: "홈", reason: "no-tile" }] });
  assert.equal(collect([opened(200, "clock"), opened(210, "clock")]).measures[0].tile, "clock");
});

test("본문 자리를 찾지 못한 화면은 느린 화면이 아니라 재지 못한 화면이다", () => {
  const visit = (kind) => ({ screen: "work", label: "넣을 공고", kind, bodyMilliseconds: null, rows: 0, reads: [] });
  assert.deepEqual(collect([visit("first"), visit("again")]).unmeasured, [
    { screen: "work", label: "넣을 공고", reason: "no-page" },
    { screen: "work", label: "넣을 공고", reason: "no-page" },
  ]);
});

test("첫 바퀴는 따로 적고, 가장 느린 API 셋을 번호 없이 남긴다", () => {
  const visit = (bodyMilliseconds, id) => ({
    screen: "auction",
    label: "공고 상세",
    kind: "first",
    bodyMilliseconds,
    rows: 12,
    reads: [
      { path: `/api/v1/auctions/${id}`, milliseconds: 300 },
      { path: "/api/v1/me/areas", milliseconds: 90 },
      { path: "/api/v1/me/home", milliseconds: 80 },
      { path: "/api/v1/intake/status", milliseconds: 20 },
    ],
  });
  const { measures, unmeasured } = collect([visit(9_000, 1), visit(1_000, 1), visit(1_200, 2), visit(1_100, 3)]);
  assert.equal(measures.length, 1);
  assert.deepEqual(unmeasured, []);
  const [measure] = measures;
  assert.equal(measure.warmupMilliseconds, 9_000);
  assert.deepEqual(measure.milliseconds, [1_000, 1_200, 1_100]);
  assert.deepEqual(measure.slowestReads.map(({ path }) => path), ["/api/v1/auctions/{id}", "/api/v1/me/areas", "/api/v1/me/home"]);
});

test("세션 쿠키는 부호화된 값 그대로 공개 주소에 넣는다", () => {
  const cookie = cookieOf("__Secure-eatbid.session_token=abc.def%3D; Path=/; HttpOnly; Secure; SameSite=Lax", "https://eatbid.net");
  assert.equal(cookie.name, "__Secure-eatbid.session_token");
  assert.equal(cookie.value, "abc.def%3D");
  assert.equal(cookie.url, "https://eatbid.net");
});

test("재는 화면이 web에 있고, 본문 자리와 칸을 찾는 속성을 셸과 펼침판이 붙인다", () => {
  for (const screen of SCREENS)
    assert.ok(existsSync(new URL(`.${screen.path.replaceAll("{", "[").replaceAll("}", "]")}/page.tsx`, WORKSPACE)), screen.label);
  const script = readFileSync(new URL("./body-done.js", import.meta.url), "utf8");
  const tile = readFileSync(new URL("../../shared/ui/expand-board/board-tile.tsx", WORKSPACE), "utf8");
  for (const [used, given] of [
    ['[data-slot="board-tile"]', "data-slot='board-tile'"],
    ['[data-slot="tile-toggle"][aria-expanded="false"]', "data-slot='tile-toggle'"],
    ['"data-expanded"', "data-expanded={"],
    ["dataset.tile", "data-tile={id}"],
  ]) {
    assert.ok(script.includes(used), used);
    assert.ok(tile.includes(given), given);
  }
  assert.ok(tile.includes("aria-expanded={isOpen}"));
  const shell = readFileSync(new URL("../../shell/layout/workspace-page.tsx", WORKSPACE), "utf8");
  assert.ok(script.includes('[data-slot="workspace-page"]') && shell.includes("data-slot='workspace-page'"));
});

test("결과 파일이 없으면 처음이고, 깨졌거나 꼴이 다르면 빈 기록으로 새로 시작했다고 알린다", () => {
  const folder = mkdtempSync(path.join(tmpdir(), "speed-probe-"));
  try {
    const file = path.join(folder, "history.json");
    assert.deepEqual(readHistory(file), { history: EMPTY_HISTORY, isReset: false });
    assert.deepEqual(readHistory(folder), { history: EMPTY_HISTORY, isReset: false });
    for (const broken of ["", '{"schemaVersion":1,"rou', '{"schemaVersion":2,"rounds":[]}', '{"schemaVersion":1}']) {
      writeFileSync(file, broken);
      assert.deepEqual(readHistory(file), { history: EMPTY_HISTORY, isReset: true });
    }
    writeFileSync(file, JSON.stringify(EMPTY_HISTORY));
    assert.deepEqual(readHistory(file), { history: EMPTY_HISTORY, isReset: false });
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test("로그에 남는 오류에는 공고 번호도 토큰도 없다", () => {
  const failure = new Error("page.goto: Timeout 60000ms exceeded at https://eatbid.net/auctions/4821?from=1\nCall log:\n  - /auctions/4821");
  assert.equal(errorLine(failure), "page.goto: Timeout 60000ms exceeded at https://eatbid.net/auctions/{id}?from=1");
  assert.equal(errorLine(new TypeError("fetch failed", { cause: { code: "ECONNREFUSED" } })), "fetch failed (ECONNREFUSED)");
  assert.equal(authorizationOf("abc"), "Bearer abc");
  assert.throws(() => authorizationOf("secret\nvalue"), (error) => !error.message.includes("secret"));
});

test("토큰이 없으면 서버에 묻지 않고 건너뛴 까닭을 로그에 남기며 실패로 끝나지 않는다", () => {
  for (const EATBID_SPEED_PROBE_TOKEN of [undefined, ""]) {
    // 서버 주소도 주지 않는다. 서버를 부르려 했다면 여기서 실패한다.
    const next = spawnSync(process.execPath, [fileURLToPath(new URL("probe.mjs", import.meta.url)), "next", "없는-파일.json"], {
      encoding: "utf8",
      env: { ...process.env, EATBID_SPEED_PROBE_TOKEN, SPEED_PROBE_SERVER_ORIGIN: undefined },
    });
    assert.equal(next.status, 0);
    // 셸은 이 한 단어만 읽고 브라우저를 내려받지 않은 채 끝낸다.
    assert.equal(next.stdout, "none\n");
    assert.equal(JSON.parse(next.stderr).event, "speed_probe_skipped");
  }
});

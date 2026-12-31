import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

import { collect, cookieOf, pathShape, pathsOf, pickSamples, SCREENS } from "./probe.mjs";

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

test("열린 공고가 없으면 공고 상세와 학교를 빼고 나머지 화면만 잰다", () => {
  const samples = pickSamples([], NOW);
  assert.deepEqual(pathsOf(SCREENS, samples).map(({ screen }) => screen), ["home", "results", "work"]);
  assert.deepEqual(
    pathsOf(SCREENS, { auctionId: "5", organizationId: "71" }).map(({ path }) => path).slice(-2),
    ["/auctions/5", "/organizations/71"],
  );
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
  const [measure, ...rest] = collect([visit(9_000, 1), visit(1_000, 1), visit(1_200, 2), visit(1_100, 3)]);
  assert.equal(rest.length, 0);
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

test("재는 화면과 눌러 보는 칸이 web에 있다", () => {
  for (const { path, label } of SCREENS)
    assert.ok(existsSync(new URL(`.${path.replaceAll("{", "[").replaceAll("}", "]")}/page.tsx`, WORKSPACE)), label);
  const { tile } = SCREENS.find(({ screen }) => screen === "home");
  const tiles = readFileSync(new URL("./home/_results/utils/tile.ts", WORKSPACE), "utf8");
  assert.ok(tiles.includes(`id: '${tile}'`), "홈에서 눌러 보는 칸의 이름이 바뀌었다");
});

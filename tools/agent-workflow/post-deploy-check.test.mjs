import assert from "node:assert/strict";
import test from "node:test";

import {
  BUILD_HEADER,
  SMOKE_CHECKS,
  composeFailureNote,
  kstLedgerWindow,
  ledgerPath,
  judgeLedgerSetup,
  judgeRollout,
  judgeSmoke,
  judgeTimeout,
  runPostDeployCheck,
} from "./post-deploy-check.mjs";

const RELEASE = "a".repeat(40);
const OLD = "b".repeat(40);
const NEWER = "c".repeat(40);

function response({ status = 200, build, location } = {}) {
  const headers = new Headers();
  if (build) headers.set(BUILD_HEADER, build);
  if (location) headers.set("location", location);
  return { status, headers, arrayBuffer: async () => new ArrayBuffer(0) };
}

/** 운영이 이 릴리스로 바뀐 뒤의 정상 응답이다. */
function healthy(build = RELEASE) {
  return async (url) => {
    const path = new URL(url).pathname;
    if (path === "/api/auth/get-session") return response({ build });
    if (path === "/login") return response();
    return response({ status: 307, location: `/login?next=${encodeURIComponent(path)}` });
  };
}

test("서버가 이 릴리스 커밋으로 답하면 반영됐다고 본다", () => {
  assert.equal(judgeRollout({ releaseSha: RELEASE, servedSha: RELEASE }), "deployed");
  assert.equal(judgeRollout({ releaseSha: RELEASE, servedSha: OLD, relation: "behind" }), "waiting");
  assert.equal(judgeRollout({ releaseSha: RELEASE, servedSha: undefined }), "waiting");
});

test("더 새 릴리스가 먼저 반영됐으면 이 릴리스도 들어간 것으로 본다", () => {
  assert.equal(judgeRollout({ releaseSha: RELEASE, servedSha: NEWER, relation: "ahead" }), "superseded");
  assert.equal(judgeRollout({ releaseSha: RELEASE, servedSha: NEWER, relation: "diverged" }), "waiting");
});

test("세 번 중 한 번이라도 코드와 3초 예산을 맞추면 통과하고, 다 틀리면 실제 값을 남긴다", () => {
  const login = SMOKE_CHECKS[0];
  assert.deepEqual(judgeSmoke([{ check: login, attempts: [{ status: 200, ms: 3_500 }, { status: 200, ms: 400 }] }]), { ok: true, failures: [] });

  const verdict = judgeSmoke([{ check: login, attempts: [{ status: 502, ms: 120 }, { status: 200, ms: 4_100 }, { status: 0, ms: 10_000, error: "timeout" }] }]);
  assert.equal(verdict.ok, false);
  assert.match(verdict.failures[0], /로그인 화면 `\/login`: 기대 200·3000ms 이내, 실제 502 120ms, 200 4100ms, 오류 timeout/u);
});

test("보호 화면은 로그인으로 보내는 곳까지 맞아야 한다 — 다른 곳으로 보내면 실패다", () => {
  const work = SMOKE_CHECKS.find((check) => check.path === "/work");
  assert.equal(judgeSmoke([{ check: work, attempts: [{ status: 307, ms: 100, location: "/login?next=%2Fwork" }] }]).ok, true);
  assert.equal(judgeSmoke([{ check: work, attempts: [{ status: 307, ms: 100, location: "/maintenance" }] }]).ok, false);
});

test("마감까지 반영을 못 보면 자동 릴리스는 실패, 사람이 태그한 릴리스는 경고다 — 마이그레이션 릴리스는 사람이 동기화한다", () => {
  assert.equal(judgeTimeout({ event: "workflow_dispatch" }), "fail");
  assert.equal(judgeTimeout({ event: "push" }), "warn");
});

test("옛 서버가 답하는 동안 기다렸다가 새 커밋이 보이면 화면을 잰다", async () => {
  let polls = 0;
  const fetchImpl = async (url, init) => {
    if (new URL(url).pathname === "/api/auth/get-session" && polls < 2) {
      polls += 1;
      return response({ build: OLD });
    }
    return healthy()(url, init);
  };
  const result = await runPostDeployCheck({
    origin: "https://example.test", releaseSha: RELEASE, event: "workflow_dispatch", deadlineMs: 60_000, pollMs: 1,
    fetchImpl, compare: () => "behind", sleep: async () => {},
  });
  assert.equal(polls, 2);
  assert.equal(result.outcome, "ok");
});

test("반영 뒤 화면이 깨졌으면 실패와 그 이유를 낸다", async () => {
  const fetchImpl = async (url, init) => (new URL(url).pathname === "/login" ? response({ status: 500 }) : healthy()(url, init));
  const result = await runPostDeployCheck({
    origin: "https://example.test", releaseSha: RELEASE, event: "workflow_dispatch", deadlineMs: 60_000,
    fetchImpl, compare: () => undefined, sleep: async () => {},
  });
  assert.equal(result.outcome, "fail");
  assert.equal(result.failures.length, 1);
  assert.match(result.failures[0], /^로그인 화면/u);
});

test("서버가 끝내 옛 커밋이면 마감에서 멈춘다", async () => {
  const result = await runPostDeployCheck({
    origin: "https://example.test", releaseSha: RELEASE, event: "workflow_dispatch", deadlineMs: 0,
    fetchImpl: healthy(OLD), compare: () => "behind", sleep: async () => {},
  });
  assert.equal(result.outcome, "fail");
  assert.match(result.reason, new RegExp(OLD, "u"));
});

test("실패 기록은 버전·회차와 자동으로 되돌리지 않는 이유를 남긴다", () => {
  const note = composeFailureNote({ version: "v0.1.101", releaseSha: RELEASE, runUrl: "https://x/runs/1", reason: "깨졌다", failures: ["로그인 화면"] });
  assert.match(note, /^## v0\.1\.101 \(aaaaaaaa\)/u);
  assert.match(note, /- 로그인 화면/u);
  assert.match(note, /자동으로 되돌리지 않는다/u);
});

test("장부 경로는 계약의 getBusinessAuctionLedger와 같다 — 이 스크립트는 계약 패키지를 못 읽어 경로를 따로 적는다", async () => {
  const { readFile } = await import("node:fs/promises");
  const contract = await readFile(new URL("../../packages/contracts/src/api/v1/me/auction-ledger.operations.ts", import.meta.url), "utf8");
  const business = contract.slice(contract.indexOf("getBusinessAuctionLedger: defineOperation"), contract.indexOf("getOrganizationAuctionLedger: defineOperation"));
  assert.match(business, /method: "get"/u);
  assert.match(business, /versioning: \{ kind: "uri", prefix: "api", version: "1" \}/u);
  assert.match(business, /route: \{ resource: "me", segments: \["businesses", pathParameter\("businessId"\), "auction-ledger"\] \}/u);
  assert.match(contract, /fromMonth: kstMonthTextSchema,\s+throughMonth: kstMonthTextSchema/u);
  assert.equal(
    ledgerPath({ businessId: "42", fromMonth: "2026-01", throughMonth: "2026-12" }),
    "/api/v1/me/businesses/42/auction-ledger?fromMonth=2026-01&throughMonth=2026-12",
  );
});

test("장부 창은 이번 KST 달까지 12달이다 — UTC로는 아직 전날·전달이어도 KST 달을 쓴다", () => {
  assert.deepEqual(kstLedgerWindow(new Date("2026-12-08T16:00:00Z")), { fromMonth: "2026-01", throughMonth: "2026-12" });
  assert.deepEqual(kstLedgerWindow(new Date("2026-12-31T15:30:00Z")), { fromMonth: "2026-02", throughMonth: "2027-01" });
});

test("토큰과 사업장 id가 다 있어야 장부를 재고, 없으면 실패가 아니라 경고다", () => {
  assert.deepEqual(judgeLedgerSetup({ token: "ebm_x", businessId: "42" }), { run: true });
  assert.match(judgeLedgerSetup({}).warning, /아직 없다/u);
  assert.match(judgeLedgerSetup({ token: "ebm_x" }).warning, /하나가 없거나/u);
  assert.match(judgeLedgerSetup({ token: "ebm_x", businessId: "abc" }).warning, /숫자가 아니다/u);
});

test("장부 확인은 기계 토큰을 Authorization으로 싣고 실패하면 다른 확인처럼 실패로 쌓인다", async () => {
  const seen = [];
  const fetchImpl = async (url, init) => {
    const parsed = new URL(url);
    if (parsed.pathname.endsWith("/auction-ledger")) {
      seen.push({ path: `${parsed.pathname}${parsed.search}`, authorization: init.headers?.authorization });
      return response({ status: 401 });
    }
    return healthy()(url, init);
  };
  const result = await runPostDeployCheck({
    origin: "https://example.test", releaseSha: RELEASE, event: "workflow_dispatch", deadlineMs: 60_000,
    fetchImpl, compare: () => undefined, sleep: async () => {},
    ledger: { token: "ebm_secret", businessId: "42" }, now: () => new Date("2026-12-08T16:00:00Z"),
  });
  assert.equal(result.outcome, "fail");
  assert.equal(seen.length, 3);
  assert.deepEqual(seen[0], { path: "/api/v1/me/businesses/42/auction-ledger?fromMonth=2026-01&throughMonth=2026-12", authorization: "Bearer ebm_secret" });
  assert.match(result.failures[0], /^장부 조회\(기계 토큰\)/u);
  assert.doesNotMatch(result.failures[0], /ebm_secret/u);
});

test("등록 전이면 장부를 건너뛰고 경고만 남기며 결과는 통과다", async () => {
  const result = await runPostDeployCheck({
    origin: "https://example.test", releaseSha: RELEASE, event: "workflow_dispatch", deadlineMs: 60_000,
    fetchImpl: healthy(), compare: () => undefined, sleep: async () => {},
  });
  assert.equal(result.outcome, "ok");
  assert.equal(result.warnings.length, 1);
});

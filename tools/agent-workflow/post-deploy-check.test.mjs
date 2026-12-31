import assert from "node:assert/strict";
import test from "node:test";

import {
  MAX_LISTED_URLS,
  SMOKE_CHECKS,
  composeFailureNote,
  extractHostUrls,
  judgeHosts,
  judgeRollout,
  judgeSmoke,
  judgeTimeout,
  runPostDeployCheck,
} from "./post-deploy-check.mjs";
import { BUILD_HEADER } from "./rollout-gaps.mjs";

const RELEASE = "a".repeat(40);
const OLD = "b".repeat(40);
const NEWER = "c".repeat(40);
const ROLLOUT_PATH = "/api/v1/extension/compatibility";

/** 기다림이 곧 시각이 되는 시계다. 몇 분짜리 배포를 실제로 기다리지 않고 1초 간격까지 그대로 본다. */
function fakeClock() {
  let at = 0;
  return { now: () => at, sleep: async (ms) => { at += ms; } };
}

function response({ status = 200, build, location, body = "" } = {}) {
  const headers = new Headers();
  if (build) headers.set(BUILD_HEADER, build);
  if (location) headers.set("location", location);
  return { status, headers, arrayBuffer: async () => new ArrayBuffer(0), text: async () => body };
}

const ORIGIN = "https://example.test";
const SITEMAP = `<urlset><url><loc>${ORIGIN}/privacy</loc></url><url><loc>${ORIGIN}/terms</loc></url></urlset>`;
const ROBOTS = `User-Agent: *
Disallow: /

Sitemap: ${ORIGIN}/sitemap.xml
`;
const LOGIN = `<head><meta property="og:image" content="${ORIGIN}/opengraph-image?x"/><link rel="icon" href="/icon.svg"/></head>`;

/** 운영이 이 릴리스로 바뀐 뒤의 정상 응답이다. */
function healthy(build = RELEASE) {
  return async (url) => {
    const path = new URL(url).pathname;
    if (path === "/api/auth/get-session" || path === ROLLOUT_PATH) return response({ build });
    if (path === "/login") return response({ body: LOGIN });
    if (path === "/") return response({ body: "<main>랜딩</main>" });
    if (path === "/sitemap.xml") return response({ body: SITEMAP });
    if (path === "/robots.txt") return response({ body: ROBOTS });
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

test("첫 화면은 세션 없이 랜딩으로 답해야 한다 — 로그인으로 보내면 실패다", () => {
  const landing = SMOKE_CHECKS.find((check) => check.path === "/");
  assert.equal(judgeSmoke([{ check: landing, attempts: [{ status: 200, ms: 300 }] }]).ok, true);
  const verdict = judgeSmoke([{ check: landing, attempts: [{ status: 307, ms: 100, location: "/login?next=%2F" }] }]);
  assert.equal(verdict.ok, false);
  assert.match(verdict.failures[0], /첫 화면\(랜딩\) `\/`: 기대 200/u);
});

test("마감까지 반영을 못 보면 자동 릴리스는 실패, 사람이 태그한 릴리스는 경고다 — 마이그레이션 릴리스는 사람이 동기화한다", () => {
  assert.equal(judgeTimeout({ event: "workflow_dispatch" }), "fail");
  assert.equal(judgeTimeout({ event: "push" }), "warn");
});

test("옛 서버가 답하는 동안 기다렸다가 새 커밋이 보이면 화면을 잰다", async () => {
  let polls = 0;
  const fetchImpl = async (url, init) => {
    if (new URL(url).pathname === ROLLOUT_PATH && polls < 2) {
      polls += 1;
      return response({ build: OLD });
    }
    return healthy()(url, init);
  };
  const result = await runPostDeployCheck({
    origin: "https://example.test", releaseSha: RELEASE, event: "workflow_dispatch", deadlineMs: 60_000, settleMs: 0,
    fetchImpl, compare: () => "behind", sleep: async () => {},
  });
  assert.equal(polls, 2);
  assert.equal(result.outcome, "ok");
});

test("새 버전이 보인 뒤에도 정한 시간만큼 더 재고, 그 사이의 끊김을 기록하되 결과는 실패로 만들지 않는다", async () => {
  const clock = fakeClock();
  const fetchImpl = async (url, init) => {
    const { pathname } = new URL(url);
    if (pathname === ROLLOUT_PATH) return response({ build: clock.now() < 5_000 ? OLD : RELEASE });
    // 화면 서버는 API 서버보다 늦게 바뀐다. 새 커밋을 보자마자 멈추면 이 끊김을 놓친다.
    if (pathname === "/work" && clock.now() >= 8_000 && clock.now() < 12_000) return response({ status: 502 });
    return healthy()(url, init);
  };
  const result = await runPostDeployCheck({
    origin: ORIGIN, releaseSha: RELEASE, event: "workflow_dispatch", deadlineMs: 60_000, settleMs: 20_000,
    fetchImpl, compare: () => "behind", ...clock,
  });
  assert.equal(result.outcome, "ok");
  assert.deepEqual(result.gaps, [
    "화면 서버: 26번 불러 1번 끊김, 가장 긴 끊김 약 4초(502 4번)",
    "API 서버: 26번 불러 끊김 없음",
  ]);
});

test("1초마다 불러도 같은 커밋의 앞뒤 관계는 한 번만 묻고, 답을 못 받았으면 15초 뒤에 다시 묻는다", async () => {
  const run = async (answers) => {
    const clock = fakeClock();
    const asked = [];
    await runPostDeployCheck({
      origin: ORIGIN, releaseSha: RELEASE, event: "push", deadlineMs: 40_000, settleMs: 0, fetchImpl: healthy(OLD),
      compare: () => { asked.push(clock.now()); return answers[asked.length - 1]; }, ...clock,
    });
    return asked;
  };
  assert.deepEqual(await run(["behind"]), [0]);
  assert.deepEqual(await run([undefined, "behind"]), [0, 15_000]);
});

test("마감에서 멈춰도 그때까지 잰 끊김을 남긴다", async () => {
  const clock = fakeClock();
  const result = await runPostDeployCheck({
    origin: ORIGIN, releaseSha: RELEASE, event: "push", deadlineMs: 3_000, settleMs: 0,
    fetchImpl: async () => response({ status: 503 }), compare: () => undefined, ...clock,
  });
  assert.equal(result.outcome, "warn");
  assert.match(result.gaps[1], /^API 서버: .*1번 끊김, 가장 긴 끊김 약 \d+초\(503 \d+번\), 재기를 마칠 때까지 이어짐$/u);
});

test("반영 뒤 화면이 깨졌으면 실패와 그 이유를 낸다", async () => {
  const fetchImpl = async (url, init) => (new URL(url).pathname === "/login" ? response({ status: 500 }) : healthy()(url, init));
  const result = await runPostDeployCheck({
    origin: "https://example.test", releaseSha: RELEASE, event: "workflow_dispatch", deadlineMs: 60_000, settleMs: 0,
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

test("사이트맵·robots·정본·공유 주소에서 호스트를 단언할 절대 주소만 뽑는다", () => {
  assert.deepEqual(extractHostUrls("/sitemap.xml", SITEMAP), [`${ORIGIN}/privacy`, `${ORIGIN}/terms`]);
  assert.deepEqual(extractHostUrls("/robots.txt", ROBOTS), [`${ORIGIN}/sitemap.xml`]);
  assert.deepEqual(
    extractHostUrls("/login", `<link rel="canonical" href="https://old.test/login"/><meta property="og:url" content="/login"/>${LOGIN}`),
    ["https://old.test/login", `${ORIGIN}/opengraph-image?x`],
  );
});

test("정본·사이트맵 주소가 다른 호스트를 가리키면 200이어도 실패다", () => {
  const ok = judgeHosts({ origin: ORIGIN, bodies: { "/sitemap.xml": SITEMAP, "/robots.txt": ROBOTS, "/login": LOGIN } });
  assert.deepEqual(ok, { ok: true, failures: [], wrongHost: false });

  const wrong = judgeHosts({
    origin: ORIGIN,
    bodies: { "/sitemap.xml": SITEMAP.replace(`${ORIGIN}/terms`, "http://localhost:3000/terms"), "/robots.txt": ROBOTS, "/login": LOGIN },
  });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.failures[0], "사이트맵 주소 `/sitemap.xml`: https://example.test가 아닌 http://localhost:3000/terms");
});

test("사이트맵이 비었거나 읽히지 않으면 본 응답과 함께 실패이고 로그인 화면 본문이 없으면 응답 코드 검사에 맡긴다", () => {
  const verdict = judgeHosts({
    origin: ORIGIN,
    bodies: { "/sitemap.xml": "<urlset></urlset>", "/robots.txt": undefined, "/login": undefined },
    seen: { "/robots.txt": ["308 → /robots", "오류 timeout"], "/login": ["502"] },
  });
  assert.deepEqual(verdict.failures, [
    "사이트맵 주소 `/sitemap.xml`: 절대 주소가 하나도 없다",
    "robots의 사이트맵 줄 `/robots.txt`: 200 본문을 읽지 못했다(본 응답: 308 → /robots, 오류 timeout)",
  ]);
});

test("호스트가 통째로 틀려도 한 자리의 실패 줄은 상한까지만 내고 나머지는 건수로 줄인다", () => {
  const locs = Array.from({ length: MAX_LISTED_URLS + 3 }, (_, index) => `<url><loc>https://staging.test/p${index}</loc></url>`).join("");
  const verdict = judgeHosts({ origin: ORIGIN, bodies: { "/sitemap.xml": `<urlset>${locs}</urlset>`, "/robots.txt": ROBOTS, "/login": LOGIN } });
  assert.equal(verdict.failures.length, MAX_LISTED_URLS + 1);
  assert.equal(verdict.failures.at(-1), "사이트맵 주소 `/sitemap.xml`: 외 3건");
});

test("공유 주소 속성은 작은따옴표도 읽고 data-rel 같은 다른 속성은 rel로 읽지 않는다", () => {
  assert.deepEqual(extractHostUrls("/login", `<meta property='og:image' content='https://old.test/a.png'>`), ["https://old.test/a.png"]);
  assert.deepEqual(extractHostUrls("/login", `<link data-rel="canonical" href="https://old.test/x">`), []);
});

test("사이트맵이 리다이렉트로 답하면 그 코드와 행선지를 실패 줄에 남긴다", async () => {
  const fetchImpl = async (url, init) =>
    new URL(url).pathname === "/sitemap.xml" ? response({ status: 308, location: "/sitemap" }) : healthy()(url, init);
  const result = await runPostDeployCheck({
    origin: ORIGIN, releaseSha: RELEASE, event: "workflow_dispatch", deadlineMs: 60_000, settleMs: 0,
    fetchImpl, compare: () => undefined, sleep: async () => {},
  });
  assert.equal(result.outcome, "fail");
  assert.match(result.failures[0], /200 본문을 읽지 못했다\(본 응답: 308 → \/sitemap, 308 → \/sitemap, 308 → \/sitemap\)/u);
  // 리다이렉트는 호스트 설정 문제가 아니므로 빌드 환경 변수를 보라고 하지 않는다.
  assert.doesNotMatch(result.reason, /NEXT_PUBLIC_APP_URL/u);
});

test("반영 뒤 사이트맵이 다른 호스트를 가리키면 배포 후 확인이 실패한다", async () => {
  const fetchImpl = async (url, init) =>
    new URL(url).pathname === "/sitemap.xml" ? response({ body: SITEMAP.replaceAll(ORIGIN, "https://staging.test") }) : healthy()(url, init);
  const result = await runPostDeployCheck({
    origin: ORIGIN, releaseSha: RELEASE, event: "workflow_dispatch", deadlineMs: 60_000, settleMs: 0,
    fetchImpl, compare: () => undefined, sleep: async () => {},
  });
  assert.equal(result.outcome, "fail");
  assert.equal(result.failures.length, 2);
  assert.match(result.failures[0], /^사이트맵 주소/u);
  assert.match(result.reason, /NEXT_PUBLIC_APP_URL/u);
});

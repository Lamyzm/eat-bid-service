import assert from "node:assert/strict";
import test from "node:test";

import { GAP_TARGETS, describeGaps, judgeGaps, takeSample } from "./rollout-gaps.mjs";

const ORIGIN = "https://example.test";

/** 1초 간격 표본이다. 글자 하나가 한 번 부른 결과다: `o`는 응답, `x`는 502, `t`는 시간 초과. */
function samples(pattern) {
  return [...pattern].map((mark, index) => ({
    at: index * 1_000,
    ok: mark === "o",
    seen: { o: "200", x: "502", t: "오류 TimeoutError" }[mark],
  }));
}

test("연달아 두 번 이상 실패한 것만 끊김으로 세고 한 번 실패는 따로 센다", () => {
  const verdict = judgeGaps(samples("ooxooxxxoo"), 10_000);
  assert.equal(verdict.total, 10);
  assert.equal(verdict.singles, 1);
  assert.deepEqual(verdict.gaps, [{ ms: 3_000, count: 3, open: false, seen: { 502: 3 } }]);
});

test("끊김 시간은 처음 실패한 요청부터 다시 응답한 요청까지다", () => {
  const slow = [
    { at: 0, ok: true, seen: "200" },
    { at: 1_000, ok: false, seen: "오류 TimeoutError" },
    { at: 4_000, ok: false, seen: "502" },
    { at: 5_000, ok: true, seen: "200" },
  ];
  assert.deepEqual(judgeGaps(slow, 5_000).gaps, [{ ms: 4_000, count: 2, open: false, seen: { "오류 TimeoutError": 1, 502: 1 } }]);
});

test("재기를 마칠 때까지 응답이 없으면 마친 시각까지 세고 이어지는 중이라고 표시한다", () => {
  assert.deepEqual(judgeGaps(samples("oxx"), 3_500).gaps, [{ ms: 2_500, count: 2, open: true, seen: { 502: 2 } }]);
});

test("실패가 없거나 표본이 없으면 끊김이 없다", () => {
  assert.deepEqual(judgeGaps(samples("ooo"), 3_000), { total: 3, singles: 0, gaps: [] });
  assert.deepEqual(judgeGaps([], 0), { total: 0, singles: 0, gaps: [] });
});

test("5xx와 응답 없음만 실패다 — 4xx와 로그인으로 보내는 응답은 서버가 답한 것이다", async () => {
  const at = () => 7;
  const reply = (status) => async () => ({ status, headers: new Headers({ "x-eatbid-build": "abc" }), arrayBuffer: async () => new ArrayBuffer(0) });
  const target = GAP_TARGETS[0];
  assert.deepEqual(await takeSample({ origin: ORIGIN, target, fetchImpl: reply(307), now: at }), { at: 7, ok: true, seen: "307", build: "abc" });
  assert.equal((await takeSample({ origin: ORIGIN, target, fetchImpl: reply(400), now: at })).ok, true);
  assert.equal((await takeSample({ origin: ORIGIN, target, fetchImpl: reply(503), now: at })).ok, false);
  const broken = await takeSample({ origin: ORIGIN, target, fetchImpl: async () => { throw new TypeError("fetch failed"); }, now: at });
  assert.deepEqual(broken, { at: 7, ok: false, seen: "오류 TypeError", build: undefined });
});

test("기록은 서버마다 한 줄이고 끊긴 횟수, 가장 긴 시간, 본 응답을 적는다", () => {
  const [web, api] = GAP_TARGETS;
  const lines = describeGaps([
    { target: web, verdict: judgeGaps(samples("oxxoxxxoxo"), 10_000) },
    { target: api, verdict: judgeGaps(samples("oooooooooo"), 10_000) },
  ]);
  assert.deepEqual(lines, [
    "화면 서버: 10번 불러 2번 끊김, 가장 긴 끊김 약 3초(502 3번), 한 번만 실패 1번",
    "API 서버: 10번 불러 끊김 없음",
  ]);
});

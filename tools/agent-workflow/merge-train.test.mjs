import assert from "node:assert/strict";
import test from "node:test";

import { classifyPullRequest, normalizeChecks, planTrainStep } from "./merge-train.mjs";

const REQUIRED = ["아키텍처·테스트·빌드 검증", "프론트엔드 browser 기반 검증", "로컬 Argo에 진짜 템플릿 제출 검증"];
const green = REQUIRED.map((name) => ({ name, status: "COMPLETED", conclusion: "SUCCESS", startedAt: "2026-12-10T01:00:00Z" }));
const pr = (number, mergeStateStatus, checks = green, extra = {}) => ({
  number,
  isDraft: false,
  autoMerge: true,
  mergeStateStatus,
  headSha: `sha${number}`,
  checks,
  ...extra,
});

test("자동 병합을 켜지 않았거나 초안인 PR은 열차에 태우지 않는다 — 병합 결정은 열차가 대신하지 않는다", () => {
  assert.equal(classifyPullRequest(pr(1, "BEHIND", green, { autoMerge: false }), REQUIRED), "excluded");
  assert.equal(classifyPullRequest(pr(1, "BEHIND", green, { isDraft: true }), REQUIRED), "excluded");
});

test("required check가 모두 초록인 BEHIND PR만 최신화 후보다", () => {
  assert.equal(classifyPullRequest(pr(1, "BEHIND"), REQUIRED), "behind-success");
  const oneRunning = green.map((check, index) => (index === 0 ? { ...check, status: "IN_PROGRESS", conclusion: null } : check));
  assert.equal(classifyPullRequest(pr(1, "BEHIND", oneRunning), REQUIRED), "behind-pending");
  const oneFailed = green.map((check, index) => (index === 1 ? { ...check, conclusion: "FAILURE" } : check));
  assert.equal(classifyPullRequest(pr(1, "BEHIND", oneFailed), REQUIRED), "behind-failure");
  assert.equal(classifyPullRequest(pr(1, "BEHIND", green.slice(0, 2)), REQUIRED), "behind-pending");
});

test("같은 이름의 check는 가장 늦게 시작한 회차로 판정한다 — 다시 돌려 초록이 된 PR을 실패로 보지 않는다", () => {
  const rerun = [...green, { name: REQUIRED[0], status: "COMPLETED", conclusion: "FAILURE", startedAt: "2026-12-10T00:00:00Z" }];
  assert.equal(classifyPullRequest(pr(1, "BEHIND", rerun), REQUIRED), "behind-success");
});

test("다시 돌린 회차가 아직 시작 전이면 옛 결과가 아니라 pending으로 본다", () => {
  const rerunQueued = [...green, { name: REQUIRED[0], status: "QUEUED", conclusion: null, startedAt: null }];
  assert.equal(classifyPullRequest(pr(1, "BEHIND", rerunQueued), REQUIRED), "behind-pending");
});

test("취소된 required check는 실패로 친다 — 병합을 막기 때문이다", () => {
  const cancelled = green.map((check, index) => (index === 2 ? { ...check, conclusion: "CANCELLED" } : check));
  assert.equal(classifyPullRequest(pr(1, "BLOCKED", cancelled), REQUIRED), "failing");
});

test("최신 main 위에서 CI가 도는 PR이 있으면 다른 PR을 최신화하지 않는다", () => {
  const running = green.map((check) => ({ ...check, status: "IN_PROGRESS", conclusion: null }));
  const plan = planTrainStep({ pullRequests: [pr(5, "BLOCKED", running), pr(3, "BEHIND")], requiredChecks: REQUIRED });
  assert.equal(plan.action, "wait");
  assert.deepEqual(plan.inFlight, [5]);
});

test("곧 병합될 초록 PR(CLEAN)이 있어도 기다린다 — 병합 순간 새로 최신화한 PR이 다시 BEHIND가 된다", () => {
  const plan = planTrainStep({ pullRequests: [pr(5, "CLEAN"), pr(3, "BEHIND")], requiredChecks: REQUIRED });
  assert.equal(plan.action, "wait");
});

test("앞을 막는 PR이 없으면 가장 먼저 연 초록 BEHIND PR 하나만 최신화한다", () => {
  const plan = planTrainStep({ pullRequests: [pr(9, "BEHIND"), pr(4, "BEHIND"), pr(2, "DIRTY")], requiredChecks: REQUIRED });
  assert.deepEqual(plan, { action: "update", number: 4, headSha: "sha4", stalled: [], conflicts: [2] });
});

test("계산 중(UNKNOWN)이거나 다른 규칙에 막힌 초록 PR은 열차를 세우지 않는다", () => {
  for (const status of ["UNKNOWN", "BLOCKED"]) {
    const plan = planTrainStep({ pullRequests: [pr(5, status), pr(3, "BEHIND")], requiredChecks: REQUIRED });
    assert.equal(plan.action, "update", status);
  }
});

test("같은 PR이 마감을 넘겨 앞을 막으면 막는 것으로 치지 않고 오래 멈춤으로 알린다", () => {
  const running = green.map((check) => ({ ...check, status: "QUEUED", conclusion: null }));
  const now = Date.parse("2026-12-10T02:00:00Z");
  const plan = planTrainStep({
    pullRequests: [pr(5, "BLOCKED", running), pr(3, "BEHIND")],
    requiredChecks: REQUIRED,
    blockingSince: { 5: now - 41 * 60_000 },
    now,
  });
  assert.equal(plan.action, "update");
  assert.deepEqual(plan.stalled, [5]);
});

test("방금 최신화한 PR은 GitHub가 아직 옛 상태를 돌려줘도 잠시 앞을 막는다 — 둘을 연달아 최신화하지 않는다", () => {
  const now = Date.parse("2026-12-10T02:00:00Z");
  const pullRequests = [pr(3, "BEHIND"), pr(4, "BEHIND")];
  const waiting = planTrainStep({ pullRequests, requiredChecks: REQUIRED, lastUpdate: { number: 3, at: now - 60_000 }, now });
  assert.deepEqual([waiting.action, waiting.inFlight], ["wait", [3]]);
  const later = planTrainStep({ pullRequests, requiredChecks: REQUIRED, lastUpdate: { number: 3, at: now - 4 * 60_000 }, now });
  assert.equal(later.action, "update");
});

test("초록 BEHIND PR이 없으면 아무것도 하지 않는다", () => {
  const failed = green.map((check) => ({ ...check, conclusion: "FAILURE" }));
  assert.equal(planTrainStep({ pullRequests: [pr(3, "BEHIND", failed)], requiredChecks: REQUIRED }).action, "idle");
});

test("StatusContext와 CheckRun을 같은 꼴로 편다", () => {
  assert.deepEqual(normalizeChecks([{ __typename: "StatusContext", context: "외부", state: "PENDING" }])[0].status, "IN_PROGRESS");
  assert.deepEqual(normalizeChecks([{ __typename: "StatusContext", context: "외부", state: "SUCCESS" }])[0], {
    name: "외부",
    status: "COMPLETED",
    conclusion: "SUCCESS",
    startedAt: undefined,
  });
  assert.equal(normalizeChecks([{ __typename: "StatusContext", context: "외부", state: "SUCCESS", createdAt: "t" }])[0].startedAt, "t");
});

import assert from "node:assert/strict";
import test from "node:test";

import { planBoardSync } from "./board.mjs";
import { branchCommand, planWorkStart } from "./work-start.mjs";

test("제목을 주면 새 issue를 만들고 그 번호로 가지 이름을 짓는다", () => {
  const plan = planWorkStart(["docs/docs-governance", "문서 체계 정리", "--owner", "기획 세션"]);

  assert.equal(plan.ok, true);
  assert.equal(plan.title, "문서 체계 정리");
  assert.equal(plan.existing, null);
  assert.equal(plan.owner, "기획 세션");
  assert.equal(plan.branchFor(844), "docs/844-docs-governance");
});

test("숫자를 주면 이미 있는 issue로 가지만 만든다", () => {
  const plan = planWorkStart(["fix/floor-chart", "788"]);

  assert.equal(plan.existing, 788);
  assert.equal(plan.title, null);
});

test("type이 목록 밖이거나 slug에 한글이 있으면 쓰는 법을 보이고 멈춘다", () => {
  assert.equal(planWorkStart(["work/floor", "제목"]).ok, false);
  assert.equal(planWorkStart(["feat/하한선", "제목"]).ok, false);
  assert.equal(planWorkStart(["feat/floor"]).ok, false);
});

test("보드에 없는 맡은 곳 이름은 issue를 만들기 전에 거절한다", () => {
  const plan = planWorkStart(["feat/floor", "제목", "--owner", "아무개"]);

  assert.equal(plan.ok, false);
  assert.match(plan.message, /맡은 곳/u);
});

test("issue 번호가 없는 세션 가지는 이름만 바꿔 한 일을 잃지 않는다", () => {
  assert.deepEqual(branchCommand({ current: "claude/brave-otter", next: "feat/9-floor" }), ["branch", "-m", "feat/9-floor"]);
});

test("main이나 다른 issue의 가지에서는 origin/main에서 새 가지를 낸다", () => {
  assert.deepEqual(branchCommand({ current: "main", next: "feat/9-floor" }), ["switch", "-c", "feat/9-floor", "origin/main"]);
  assert.deepEqual(branchCommand({ current: "fix/8-x", next: "feat/9-floor" }), ["switch", "-c", "feat/9-floor", "origin/main"]);
});

test("보드 맞추기는 밖의 열린 issue를 올리고 닫힌 항목을 끝으로, 빈 상태를 할 일로 바꾼다", () => {
  const actions = planBoardSync({
    items: [
      { id: "a", number: 1, status: "리뷰", state: "CLOSED" },
      { id: "b", number: 2, status: null, state: "OPEN" },
      { id: "c", number: 3, status: "진행 중", state: "OPEN" },
      { id: "d", number: 4, status: "끝", state: "CLOSED" },
    ],
    openIssues: [{ number: 2 }, { number: 3 }, { number: 5 }],
  });

  assert.deepEqual(actions, [
    { kind: "add", number: 5, status: "todo" },
    { kind: "status", itemId: "a", number: 1, status: "done" },
    { kind: "status", itemId: "b", number: 2, status: "todo" },
  ]);
});

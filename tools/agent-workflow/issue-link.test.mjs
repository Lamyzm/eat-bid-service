import assert from "node:assert/strict";
import test from "node:test";

import { judgeIssueLink } from "./issue-link.mjs";

const OPEN = { state: "open", isPullRequest: false };

test("가지 번호의 열린 issue와 본문 Closes 줄이 있으면 통과한다", () => {
  const verdict = judgeIssueLink({ branch: "docs/844-docs-governance", body: "Closes #844\n\n설명", issue: OPEN });

  assert.equal(verdict.ok, true);
  assert.equal(verdict.number, 844);
});

test("issue 번호 없는 가지는 work:start를 안내하며 막는다", () => {
  const verdict = judgeIssueLink({ branch: "claude/brave-otter", body: "", issue: null });

  assert.equal(verdict.ok, false);
  assert.match(verdict.problems[0], /work:start/u);
});

test("닫힌 issue나 pull request 번호에 이은 가지는 막는다", () => {
  assert.match(judgeIssueLink({ branch: "fix/9-x", body: "Closes #9", issue: { state: "closed", isPullRequest: false } }).problems[0], /닫혀/u);
  assert.match(judgeIssueLink({ branch: "fix/9-x", body: "Closes #9", issue: { state: "open", isPullRequest: true } }).problems[0], /pull request/u);
  assert.match(judgeIssueLink({ branch: "fix/9-x", body: "Closes #9", issue: null }).problems[0], /찾을 수 없/u);
});

test("본문에 그 번호를 닫는 줄이 없으면 막고, 다른 번호를 닫는 줄은 인정하지 않는다", () => {
  assert.equal(judgeIssueLink({ branch: "fix/9-x", body: "설명만", issue: OPEN }).ok, false);
  assert.equal(judgeIssueLink({ branch: "fix/9-x", body: "Closes #90", issue: OPEN }).ok, false);
  assert.equal(judgeIssueLink({ branch: "fix/9-x", body: "fixes #9", issue: OPEN }).ok, true);
});

test("봇이 여는 의존성 갱신 가지는 대상이 아니다", () => {
  assert.deepEqual(judgeIssueLink({ branch: "dependabot/npm_and_yarn/x-1.0", body: "", issue: null }), {
    ok: true,
    applies: false,
    problems: [],
  });
});

test("Linear 시절 eat-N 가지는 GitHub issue가 아니라 막는다", () => {
  assert.equal(judgeIssueLink({ branch: "eat-369-seat", body: "Linear 기록: EAT-369", issue: null }).ok, false);
});

import assert from "node:assert/strict";
import test from "node:test";

import { judgeBranch } from "./check-branch.mjs";

test("issue 번호를 든 가지에서는 커밋을 받는다", () => {
  assert.equal(judgeBranch({ branch: "docs/844-docs-governance" }).ok, true);
  assert.equal(judgeBranch({ branch: "fix/12-floor" }).ok, true);
});

test("issue 번호가 없는 가지는 work:start 안내와 함께 커밋을 거절한다", () => {
  const verdict = judgeBranch({ branch: "claude/docs-governance-9238f5" });

  assert.equal(verdict.ok, false);
  assert.match(verdict.message, /pnpm work:start/u);
  assert.match(verdict.message, /claude\/docs-governance-9238f5/u);
});

test("main에서 직접 커밋하는 것도 issue가 없는 일이라 거절한다", () => {
  assert.equal(judgeBranch({ branch: "main" }).ok, false);
});

test("detached HEAD(rebase·cherry-pick 중)는 이미 어느 가지의 일이라 받는다", () => {
  assert.deepEqual(judgeBranch({ branch: "" }), { ok: true, reason: "detached" });
});

test("CI의 릴리스 레인 커밋은 issue-link job이 따로 보므로 받는다", () => {
  assert.equal(judgeBranch({ branch: "deploy/prod", ci: true }).ok, true);
});

test("Linear 시절 eat-N 가지는 병합될 때까지 받는다", () => {
  assert.equal(judgeBranch({ branch: "eat-369-seat-assignment" }).ok, true);
});

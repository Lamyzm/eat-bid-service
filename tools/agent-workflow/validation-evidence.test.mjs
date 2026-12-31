import assert from "node:assert/strict";
import test from "node:test";

import { collectValidationEvidence, ghApi, judgeValidationEvidence } from "./validation-evidence.mjs";

const RELEASE = "a".repeat(40);
const HEAD = "b".repeat(40);
const PARENT = "c".repeat(40);
const TREE = "t".repeat(40);
const GREEN = (event, databaseId = 1) => ({ databaseId, event, status: "completed", conclusion: "success" });

test("main 회차가 초록이면 그 회차를 증거로 쓴다", () => {
  const verdict = judgeValidationEvidence({
    releaseSha: RELEASE,
    releaseTree: TREE,
    candidates: [{ headSha: RELEASE, tree: TREE, containsFirstParent: false, run: GREEN("push", 9) }],
  });

  assert.deepEqual(verdict.evidence, { runId: 9, event: "push", headSha: RELEASE });
});

test("main 회차가 돌고 있어도 같은 tree를 초록으로 본 PR 회차를 증거로 쓴다", () => {
  const verdict = judgeValidationEvidence({
    releaseSha: RELEASE,
    releaseTree: TREE,
    candidates: [
      { headSha: RELEASE, tree: TREE, containsFirstParent: false, run: { databaseId: 2, event: "push", status: "in_progress", conclusion: null } },
      { headSha: HEAD, tree: TREE, containsFirstParent: true, run: GREEN("pull_request", 3) },
    ],
  });

  assert.equal(verdict.ok, true);
  assert.deepEqual(verdict.evidence, { runId: 3, event: "pull_request", headSha: HEAD });
  assert.match(verdict.reasons[0], /#2\(push, in_progress\/-\)/u);
});

test("PR head의 tree가 릴리스 커밋과 다르면 거부한다", () => {
  const verdict = judgeValidationEvidence({
    releaseSha: RELEASE,
    releaseTree: TREE,
    candidates: [{ headSha: HEAD, tree: "d".repeat(40), containsFirstParent: true, run: GREEN("pull_request") }],
  });

  assert.equal(verdict.ok, false);
  assert.match(verdict.reasons[0], /tree가 릴리스 커밋과 다름/u);
});

test("PR head가 병합 직전 main을 품지 않으면 tree가 같아도 거부한다 — 그 회차의 merge ref는 다른 내용이었을 수 있다", () => {
  const verdict = judgeValidationEvidence({
    releaseSha: RELEASE,
    releaseTree: TREE,
    candidates: [{ headSha: HEAD, tree: TREE, containsFirstParent: false, run: GREEN("pull_request") }],
  });

  assert.equal(verdict.ok, false);
  assert.match(verdict.reasons[0], /병합 직전 main을 품지 않아/u);
});

test("가장 최근 회차가 실패·취소면 앞선 초록이 있었더라도 증거가 아니다", () => {
  for (const conclusion of ["failure", "cancelled"]) {
    const verdict = judgeValidationEvidence({
      releaseSha: RELEASE,
      releaseTree: TREE,
      candidates: [{ headSha: HEAD, tree: TREE, containsFirstParent: true, run: { databaseId: 4, event: "pull_request", status: "completed", conclusion } }],
    });
    assert.equal(verdict.ok, false);
  }
});

test("회차도 후보도 없으면 증거가 없다", () => {
  assert.equal(judgeValidationEvidence({ releaseSha: RELEASE, releaseTree: TREE, candidates: [] }).ok, false);
  const none = judgeValidationEvidence({
    releaseSha: RELEASE,
    releaseTree: TREE,
    candidates: [{ headSha: RELEASE, tree: TREE, containsFirstParent: false, run: undefined }],
  });
  assert.match(none.reasons[0], /회차 없음/u);
});

test("원격 수집은 릴리스 커밋과 병합된 PR head를 후보로 모으고 head마다 최근 회차 하나를 읽는다", () => {
  const calls = [];
  const responses = {
    [`repos/o/r/git/commits/${RELEASE}`]: { tree: { sha: TREE }, parents: [{ sha: PARENT }, { sha: HEAD }] },
    [`repos/o/r/commits/${RELEASE}/pulls`]: [
      { merged_at: "2026-12-08T09:43:15Z", head: { sha: HEAD } },
      { merged_at: null, head: { sha: "e".repeat(40) } },
    ],
    [`repos/o/r/git/commits/${HEAD}`]: { tree: { sha: TREE } },
    [`repos/o/r/compare/${PARENT}...${HEAD}`]: { status: "ahead" },
    [`repos/o/r/actions/workflows/validate.yml/runs?head_sha=${RELEASE}&per_page=1`]: {
      workflow_runs: [{ id: 10, event: "push", status: "in_progress", conclusion: null }],
    },
    [`repos/o/r/actions/workflows/validate.yml/runs?head_sha=${HEAD}&per_page=1`]: {
      workflow_runs: [{ id: 11, event: "pull_request", status: "completed", conclusion: "success" }],
    },
  };
  const api = (path) => {
    calls.push(path);
    if (!(path in responses)) throw new Error(`예상 밖 호출: ${path}`);
    return responses[path];
  };

  const verdict = collectValidationEvidence({ repository: "o/r", sha: RELEASE, api });

  assert.deepEqual(verdict.evidence, { runId: 11, event: "pull_request", headSha: HEAD });
  assert.ok(!calls.some((path) => path.includes("e".repeat(40))), "병합되지 않은 PR head는 후보가 아니다");
});

// compare 답에는 바뀐 파일의 patch가 모두 실려, 큰 PR은 spawnSync 기본 한도(1MB)를 넘는다(#1590).
test("1MB를 넘는 compare 답도 끝까지 읽는다", () => {
  const script = 'process.stdout.write(JSON.stringify({ status: "ahead", patch: "x".repeat(2 * 1024 * 1024) }))';
  assert.equal(ghApi("compare", { command: [process.execPath, "-e", script] }).status, "ahead");
});

test("gh를 실행하지 못하면 실패 글에 까닭을 적는다", () => {
  assert.throws(() => ghApi("compare", { command: ["eatbid-no-such-command"] }), /compare 실패: .*ENOENT/u);
});

import assert from "node:assert/strict";
import test from "node:test";

import { composeHoldNote, judgeAutoRelease, nextPatchVersion } from "./release-on-merge.mjs";

const GREEN = { ok: true, evidence: { runId: 1, event: "pull_request", headSha: "b".repeat(40) }, reasons: [] };

test("다음 버전은 이름순이 아니라 semver로 가장 큰 태그의 patch+1이다 — v0.1.99 다음은 v0.1.100", () => {
  assert.deepEqual(nextPatchVersion(["release/v0.1.9", "release/v0.1.99", "release/v0.1.100", "release/v0.0.500"]), {
    latestTag: "release/v0.1.100",
    nextVersion: "v0.1.101",
  });
});

test("릴리스 꼴이 아닌 태그는 무시하고, 릴리스 태그가 하나도 없으면 멈춘다", () => {
  assert.equal(nextPatchVersion(["release/v1.2.3", "v9.9.9", "release/v1.2.3-rc1"]).nextVersion, "v1.2.4");
  assert.throws(() => nextPatchVersion(["v1.0.0"]), /사람이 만듭니다/u);
});

test("마이그레이션이 없고 검증 증거가 있으면 릴리스한다", () => {
  assert.deepEqual(judgeAutoRelease({ migrationPaths: [], validation: GREEN }), { action: "release", reasons: [] });
});

test("직전 릴리스 이후 마이그레이션이 바뀌었으면 보류하고 그 경로를 보인다 — 동기화 시각은 사람이 고른다", () => {
  const verdict = judgeAutoRelease({
    migrationPaths: ["packages/db/drizzle/0042_new.sql", "packages/db/drizzle/meta/_journal.json"],
    validation: GREEN,
  });

  assert.equal(verdict.action, "hold");
  assert.match(verdict.reasons[0], /0042_new\.sql/u);
});

test("검증 증거가 없으면 보류한다", () => {
  const verdict = judgeAutoRelease({ validation: { ok: false, evidence: null, reasons: ["abcdef01: 최근 회차 #9(push, in_progress/-)가 초록이 아님"] } });

  assert.equal(verdict.action, "hold");
  assert.match(verdict.reasons[0], /#9/u);
  assert.equal(judgeAutoRelease({}).action, "hold");
});

test("이미 태그된 커밋은 다시 릴리스하지 않는다 — workflow 재실행이 버전을 하나 더 소모하지 않게", () => {
  assert.equal(judgeAutoRelease({ alreadyTagged: true, migrationPaths: ["packages/db/drizzle/x.sql"] }).action, "skip");
});

test("보류 issue 본문은 커밋·직전 릴리스·이유·사람이 할 일·실행 주소를 담는다", () => {
  const body = composeHoldNote({
    sha: "abcdef0123".padEnd(40, "0"),
    latestTag: "release/v0.1.100",
    reasons: ["직전 릴리스 이후 마이그레이션이 바뀌었습니다: packages/db/drizzle/0042_new.sql"],
    runUrl: "https://github.com/o/r/actions/runs/1",
  });

  assert.match(body, /`abcdef01`/u);
  assert.match(body, /release\/v0\.1\.100/u);
  assert.match(body, /0042_new\.sql/u);
  assert.match(body, /pnpm workflow:tag -- vX\.Y\.Z/u);
  assert.match(body, /actions\/runs\/1/u);
});

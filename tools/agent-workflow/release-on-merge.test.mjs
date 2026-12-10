import assert from "node:assert/strict";
import test from "node:test";

import { collectMigrationChanges, composeHoldNote, judgeAutoRelease, nextPatchVersion } from "./release-on-merge.mjs";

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

test("추가만 하는 마이그레이션은 함께 릴리스한다 — migration Job이 잠금 재시도로 적용한다(ADR 0091)", () => {
  const verdict = judgeAutoRelease({
    migrationPaths: ["packages/db/drizzle/20991231000000_new/migration.sql"],
    migrationSafety: { safe: true, reasons: [] },
    validation: GREEN,
  });

  assert.deepEqual(verdict, { action: "release", reasons: [] });
});

test("마이그레이션에 사람이 볼 문장이 있으면 보류하고 그 이유를 문장마다 보인다", () => {
  const verdict = judgeAutoRelease({
    migrationPaths: ["packages/db/drizzle/20991231000000_drop/migration.sql"],
    migrationSafety: { safe: false, reasons: ["20991231000000_drop/migration.sql: 기존 표 core.x에서 열을 지운다(옛 server가 아직 읽는다)"] },
    validation: GREEN,
  });

  assert.equal(verdict.action, "hold");
  assert.match(verdict.reasons.join("\n"), /core\.x에서 열을 지운다/u);
});

test("마이그레이션 자동 반영을 끄면 안전한 마이그레이션도 ADR 0081처럼 보류한다", () => {
  const verdict = judgeAutoRelease({
    migrationPaths: ["packages/db/drizzle/20991231000000_new/migration.sql"],
    migrationSafety: { safe: true, reasons: [] },
    migrationsEnabled: false,
    validation: GREEN,
  });

  assert.equal(verdict.action, "hold");
  assert.match(verdict.reasons[0], /EATBID_AUTO_RELEASE_MIGRATIONS=off/u);
  assert.equal(judgeAutoRelease({ migrationsEnabled: false, validation: GREEN }).action, "release");
});

test("마이그레이션 변경 목록에서 새 SQL은 적용 순서로 읽고, 이미 있던 SQL을 고친 것은 따로 센다 — 입력은 git diff -z", () => {
  const read = [];
  const changes = collectMigrationChanges(
    [
      "A", "packages/db/drizzle/20991231000200_b/migration.sql",
      "A", "packages/db/drizzle/20991231000200_b/snapshot.json",
      "A", "packages/db/drizzle/20991231000100_a/migration.sql",
      "M", "packages/db/drizzle/20261209194005_value_check_replay/migration.sql",
      "R100", "packages/db/drizzle/20261209163642_old/migration.sql", "packages/db/drizzle/20261209163642_renamed/migration.sql",
      "M", "packages/db/drizzle/20261209194005_value_check_replay/snapshot.json",
      "",
    ].join("\0"),
    (path) => {
      read.push(path);
      return `-- ${path}`;
    },
  );

  assert.deepEqual(changes.migrations.map(({ path }) => path), [
    "packages/db/drizzle/20991231000100_a/migration.sql",
    "packages/db/drizzle/20991231000200_b/migration.sql",
  ]);
  assert.deepEqual(read, changes.migrations.map(({ path }) => path));
  assert.deepEqual(changes.modifiedExisting, [
    "packages/db/drizzle/20261209194005_value_check_replay/migration.sql",
    "packages/db/drizzle/20261209163642_old/migration.sql",
  ]);
  assert.equal(changes.paths.length, 6);
  assert.deepEqual(changes.unreadable, []);
});

test("한글 폴더 이름도 따옴표 없이 경로로 읽고, 읽지 못한 새 SQL은 unreadable로 남겨 판정기가 보류하게 한다", () => {
  const changes = collectMigrationChanges(
    ["A", "packages/db/drizzle/20991231000100_한글/migration.sql", "A", "packages/db/drizzle/20991231000200_b/migration.sql", ""].join("\0"),
    (path) => {
      if (path.includes("_b/")) throw new Error("없음");
      return "select 1";
    },
  );

  assert.deepEqual(changes.migrations.map(({ path }) => path), ["packages/db/drizzle/20991231000100_한글/migration.sql"]);
  assert.deepEqual(changes.unreadable, ["packages/db/drizzle/20991231000200_b/migration.sql"]);
});

test("검증 증거가 없으면 보류한다", () => {
  const verdict = judgeAutoRelease({ validation: { ok: false, evidence: null, reasons: ["abcdef01: 최근 회차 #9(push, in_progress/-)가 초록이 아님"] } });

  assert.equal(verdict.action, "hold");
  assert.match(verdict.reasons[0], /#9/u);
  assert.equal(judgeAutoRelease({}).action, "hold");
});

test("이미 태그된 커밋은 다시 릴리스하지 않는다 — workflow 재실행이 버전을 하나 더 소모하지 않게", () => {
  assert.equal(judgeAutoRelease({ alreadyTagged: true, migrationPaths: ["packages/db/drizzle/x.sql"], migrationSafety: { safe: false, reasons: ["x"] } }).action, "skip");
});

test("보류 issue 본문은 커밋·직전 릴리스·이유·사람이 할 일·실행 주소를 담는다", () => {
  const body = composeHoldNote({
    sha: "abcdef0123".padEnd(40, "0"),
    latestTag: "release/v0.1.100",
    reasons: ["0042_new/migration.sql: 지운다: DROP TABLE core.x"],
    runUrl: "https://github.com/o/r/actions/runs/1",
  });

  assert.match(body, /`abcdef01`/u);
  assert.match(body, /release\/v0\.1\.100/u);
  assert.match(body, /DROP TABLE core\.x/u);
  assert.match(body, /BEGIN…ROLLBACK/u);
  assert.match(body, /pnpm workflow:tag -- vX\.Y\.Z/u);
  assert.match(body, /actions\/runs\/1/u);
});

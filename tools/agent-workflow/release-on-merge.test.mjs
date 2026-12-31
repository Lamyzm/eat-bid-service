import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { LOCK_BUDGET_MS, waiveProvenFindings } from "./migration-proof.mjs";
import { collectMigrationChanges } from "./migration-range.mjs";
import { composeRecord, rehearsalPath, sqlDigest } from "./migration-rehearsal.mjs";
import { judgeMigrationSafety } from "./migration-safety.mjs";
import { composeHoldNote, composeReleasedNote, HOLD_ISSUE_TITLE, isHoldIssue, judgeAutoRelease, nextPatchVersion, run } from "./release-on-merge.mjs";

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

test("보류 issue 본문은 커밋·직전 릴리스·이유와, 기록으로 푸는 길·사람이 태그하는 길·실행 주소를 담는다", () => {
  const body = composeHoldNote({
    sha: "abcdef0123".padEnd(40, "0"),
    latestTag: "release/v0.1.100",
    reasons: ["0042_new/migration.sql: 지운다: DROP TABLE core.x — 사람이 낼 문장입니다"],
    runUrl: "https://github.com/o/r/actions/runs/1",
  });

  assert.match(body, /`abcdef01`/u);
  assert.match(body, /release\/v0\.1\.100/u);
  assert.match(body, /DROP TABLE core\.x/u);
  assert.match(body, /packages\/db\/migration-rehearsals\/<폴더>\.json/u);
  assert.match(body, /그 PR이 병합되면 자동 릴리스가 다시 판정/u);
  assert.match(body, /BEGIN…ROLLBACK/u);
  assert.match(body, /pnpm workflow:tag -- vX\.Y\.Z/u);
  assert.match(body, /다음 자동 릴리스가 나가면 이 issue에 그 태그를 남기고 스스로 닫습니다/u);
  assert.match(body, /actions\/runs\/1/u);
});

test("릴리스가 나가면 보류 issue를 닫는다 — 이전 제목(#805)의 보류 issue도 알아보고, 닫는 글에 태그와 커밋을 남긴다", () => {
  assert.equal(isHoldIssue(HOLD_ISSUE_TITLE), true);
  assert.equal(isHoldIssue("자동 릴리스 보류: 사람이 릴리스할 병합이 있다"), true);
  assert.equal(isHoldIssue("자동 릴리스 보류: 다른 이야기"), false);

  const note = composeReleasedNote({ tag: "release/v0.1.340", sha: "abcdef0123".padEnd(40, "0"), runUrl: "https://github.com/o/r/actions/runs/2" });
  assert.match(note, /`release\/v0\.1\.340`\(main `abcdef01`\)/u);
  assert.match(note, /actions\/runs\/2/u);
});

const NOW = Date.parse("2026-12-21T16:00+09:00");
const INDEX = { path: "packages/db/drizzle/20991231000300_big_index/migration.sql", sql: `CREATE INDEX "i" ON "core"."auction_revision" ("x");` };
const NOT_NULL = { path: "packages/db/drizzle/20991231000400_not_null/migration.sql", sql: `ALTER TABLE "core"."auction_revision" ALTER COLUMN "x" SET NOT NULL;` };
const DROP = { path: "packages/db/drizzle/20991231000000_drop_old/migration.sql", sql: `DROP TABLE "core"."old";` };
const record = (migration, statementsMs = 850) =>
  composeRecord({ sqlSha256: sqlDigest(migration.sql), rehearsedAt: "2026-12-21T15:20:00+09:00", statementsMs });
/** 릴리스 커밋의 tree를 흉내 낸다: 폴더 → 기록 내용. */
const treeOf = (entries) => {
  const files = new Map(entries.map(([migration, text]) => [migration.path.split("/").at(-2), text]));
  return (folder) => files.get(folder) ?? null;
};
const releaseOf = async (migrations, recordOf) => {
  const safety = await judgeMigrationSafety({ migrations });
  const migrationSafety = waiveProvenFindings({ safety, migrations, recordOf, now: NOW });
  return { migrationSafety, verdict: judgeAutoRelease({ migrationPaths: migrations.map(({ path }) => path), migrationSafety, validation: GREEN }) };
};

test("#1162 마이그레이션은 저장소의 운영 시험 기록으로 풀려 릴리스한다 — 병합 커밋에서 이름이 바뀌어도 tree만 읽으므로 같다(v0.1.340)", async () => {
  const root = join(import.meta.dirname, "..", "..");
  const folder = "20261220114652_results_others_opened_index";
  const migration = { path: `packages/db/drizzle/${folder}/migration.sql`, sql: readFileSync(join(root, "packages/db/drizzle", folder, "migration.sql"), "utf8") };
  const { migrationSafety, verdict } = await releaseOf([migration], (name) =>
    name === folder ? readFileSync(join(root, rehearsalPath(folder)), "utf8") : null,
  );

  assert.deepEqual(verdict, { action: "release", reasons: [] });
  assert.deepEqual(migrationSafety.waived, [{ path: migration.path, folder, statementsMs: 1141.094 }]);
});

test("잠금·훑기 문장의 기록이 없거나 SQL 해시가 다르면 보류하고, 이유마다 무엇이 없는지 붙인다", async () => {
  const missing = await releaseOf([INDEX], treeOf([]));
  assert.equal(missing.verdict.action, "hold");
  assert.match(missing.verdict.reasons.join("\n"), /core\.auction_revision에 색인을 만든다.* — 운영 시험 기록이 없습니다: packages\/db\/migration-rehearsals\/20991231000300_big_index\.json/u);

  const changed = await releaseOf([INDEX], treeOf([[INDEX, record({ ...INDEX, sql: `${INDEX.sql} -- 옛 SQL` })]]));
  assert.equal(changed.verdict.action, "hold");
  assert.match(changed.verdict.reasons.join("\n"), /해시가 다릅니다/u);
});

test("사람이 낼 문장(지우기)은 기록이 있어도 보류한다 — 되감기 시험은 옛 server 호환과 되돌릴 수 없음을 재지 못한다", async () => {
  const { migrationSafety, verdict } = await releaseOf([DROP], treeOf([[DROP, record(DROP)]]));

  assert.equal(verdict.action, "hold");
  assert.match(verdict.reasons.join("\n"), /core\.old.* — 사람이 낼 문장입니다/u);
  assert.deepEqual(migrationSafety.waived, []);
});

test("한 릴리스에서 푸는 기록의 실행 시간 합이 문턱을 넘으면 모두 보류한다 — 대기 마이그레이션은 한 트랜잭션이라 잠금을 끝까지 쥔다", async () => {
  const half = LOCK_BUDGET_MS / 2 + 1;
  const { migrationSafety, verdict } = await releaseOf([INDEX, NOT_NULL], treeOf([[INDEX, record(INDEX, half)], [NOT_NULL, record(NOT_NULL, half)]]));

  assert.equal(verdict.action, "hold");
  assert.equal(migrationSafety.totalMs, half * 2);
  assert.match(verdict.reasons.join("\n"), /실행 시간 합\(2,002ms\)이 문턱\(2,000ms\)을 넘습니다/u);

  const within = await releaseOf([INDEX, NOT_NULL], treeOf([[INDEX, record(INDEX, 900)], [NOT_NULL, record(NOT_NULL, 900)]]));
  assert.equal(within.verdict.action, "release");
});

test("이미 릴리스된 마이그레이션을 고친 이유는 기록이 있어도 보류한다 — 시험한 SQL과 적용될 SQL이 같다는 보장이 없다", async () => {
  const safety = await judgeMigrationSafety({ migrations: [], modifiedExisting: ["packages/db/drizzle/20261209194005_value_check_replay/migration.sql"] });
  const migrationSafety = waiveProvenFindings({ safety, migrations: [], recordOf: () => null, now: NOW });

  assert.equal(judgeAutoRelease({ migrationPaths: ["x"], migrationSafety, validation: GREEN }).action, "hold");
});

test("한 마이그레이션에 사람이 낼 문장이 섞이면 그 마이그레이션의 잠금·훑기도 풀었다고 세지 않는다 — 요약과 시간 합이 판정과 맞는다", async () => {
  const mixed = { path: "packages/db/drizzle/20991231000500_mixed/migration.sql", sql: `CREATE INDEX "i" ON "core"."auction_revision" ("x");\nDROP TABLE "core"."old";` };
  const { migrationSafety, verdict } = await releaseOf([mixed], treeOf([[mixed, record(mixed)]]));

  assert.equal(verdict.action, "hold");
  assert.deepEqual(migrationSafety.waived, []);
  assert.equal(migrationSafety.totalMs, 0);
  assert.match(verdict.reasons.join("\n"), /색인을 만든다.* — 같은 마이그레이션에 사람이 낼 문장이 있습니다/u);
});

test("릴리스 절차는 1MB를 넘는 명령 출력을 끝까지 읽는다", () => {
  assert.equal(run(process.execPath, ["-e", 'process.stdout.write("x".repeat(2 * 1024 * 1024))']).length, 2 * 1024 * 1024);
});

test("명령을 실행하지 못하면 실패 글에 까닭을 적는다", () => {
  assert.throws(() => run("eatbid-no-such-command", []), /실패: .*ENOENT/u);
});

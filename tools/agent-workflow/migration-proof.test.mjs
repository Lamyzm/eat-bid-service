import assert from "node:assert/strict";
import test from "node:test";

import { describeProofVerdict, judgeMigrationProof, LOCK_BUDGET_MS } from "./migration-proof.mjs";
import { judgeMigrationRange } from "./migration-range.mjs";
import { composeRecord, sqlDigest } from "./migration-rehearsal.mjs";
import { judgeMigrationSafety } from "./migration-safety.mjs";

const NOW = Date.parse("2026-12-21T16:00+09:00");
const DROP = { path: "packages/db/drizzle/20991231000200_drop_old/migration.sql", sql: `DROP TABLE "core"."old";` };
const INDEX = { path: "packages/db/drizzle/20991231000300_big_index/migration.sql", sql: `CREATE INDEX "i" ON "core"."auction_revision" ("x");` };
const ADD = { path: "packages/db/drizzle/20991231000100_new_table/migration.sql", sql: `CREATE TABLE "app"."seat" ("id" bigint PRIMARY KEY);` };

const folderOf = ({ path }) => path.split("/").at(-2);
/** 마이그레이션마다 칸이 맞는 기록. `overrides`로 문장 시간이나 해시를 바꾼다. */
const recordsFor = (migrations, overrides = {}) =>
  new Map(
    migrations.map((migration) => [
      folderOf(migration),
      composeRecord({ sqlSha256: sqlDigest(migration.sql), rehearsedAt: "2026-12-21T15:20:00+09:00", statementsMs: 850, ...overrides }),
    ]),
  );
const verdictOf = async (migrations, records = new Map(), extra = {}) =>
  judgeMigrationProof({
    safety: await judgeMigrationSafety({ migrations, ...extra }),
    migrations,
    recordOf: (folder) => records.get(folder) ?? null,
    now: NOW,
  });

test("추가만 하는 마이그레이션은 지금처럼 기록 없이 통과한다", async () => {
  const verdict = await verdictOf([ADD]);

  assert.equal(verdict.applies, false);
  assert.equal(verdict.ok, true);
  assert.match(describeProofVerdict(verdict), /보지 않습니다/u);
});

test("운영 시험이 필요한 마이그레이션에 기록이 없으면 실패하고, 만들 명령과 커밋할 파일을 그 폴더 이름으로 보인다", async () => {
  const verdict = await verdictOf([ADD, INDEX]);

  assert.equal(verdict.ok, false);
  const text = describeProofVerdict(verdict);
  assert.match(text, /core\.auction_revision에 색인/u);
  assert.match(text, /운영 시험 기록이 없습니다: packages\/db\/migration-rehearsals\/20991231000300_big_index\.json/u);
  assert.match(text, /pnpm workflow:migration-rehearsal -- script 20991231000300_big_index > <저장소 밖 폴더>\/rehearsal\.sql/u);
  assert.match(text, /main-authority-cutover\.md/u);
});

test("잠금·훑기 문장의 기록이 해시까지 맞고 시간이 문턱 아래면 통과하고, 병합 뒤 보류되지 않는다고 알린다", async () => {
  const verdict = await verdictOf([ADD, INDEX], recordsFor([INDEX]));

  assert.equal(verdict.applies, true);
  assert.deepEqual(verdict.problems, []);
  assert.deepEqual(verdict.notes, []);
  assert.match(describeProofVerdict(verdict), /자동 릴리스가 이 문장으로 보류되지 않습니다/u);
});

test("사람이 낼 문장(지우기)은 기록이 있으면 병합은 막지 않되, 병합하면 자동 릴리스가 멈춘다고 알린다", async () => {
  const verdict = await verdictOf([DROP], recordsFor([DROP]));

  assert.equal(verdict.ok, true);
  assert.match(verdict.notes.join("\n"), /20991231000200_drop_old: 사람이 낼 문장이 있어 병합하면 자동 릴리스가 멈추고/u);
  assert.match(describeProofVerdict(verdict), /사람이 태그합니다/u);
});

test("잠금·훑기 문장의 실행 시간 합이 문턱을 넘으면 병합은 막지 않되 나눠 내라고 알린다", async () => {
  const verdict = await verdictOf([INDEX], recordsFor([INDEX], { statementsMs: LOCK_BUDGET_MS + 1 }));

  assert.equal(verdict.ok, true);
  assert.match(verdict.notes.join("\n"), /실행 시간 합\(2,001ms\)이 문턱\(2,000ms\)을 넘어/u);
});

test("운영 시험이 필요한 마이그레이션이 둘이면 기록도 둘이어야 한다 — 하나만 시험한 기록으로 다른 하나를 넘기지 않는다", async () => {
  const one = await verdictOf([DROP, INDEX], recordsFor([DROP]));
  assert.equal(one.ok, false);
  assert.match(one.problems.join("\n"), /20991231000300_big_index\.json/u);

  assert.equal((await verdictOf([DROP, INDEX], recordsFor([DROP, INDEX]))).ok, true);
});

test("시험한 뒤 SQL이 바뀌었으면 기록의 해시가 달라 실패한다", async () => {
  const verdict = await verdictOf([INDEX], recordsFor([{ ...INDEX, sql: `${INDEX.sql} -- 시험한 SQL` }]));

  assert.equal(verdict.ok, false);
  assert.match(verdict.problems.join("\n"), /해시가 다릅니다/u);
});

test("이미 main에 있는 마이그레이션을 고친 PR은 기록이 있어도 실패한다 — 병합되면 자동 릴리스를 묶는다", async () => {
  const verdict = await verdictOf([], new Map(), { modifiedExisting: ["packages/db/drizzle/20261209194005_value_check_replay/migration.sql"] });

  assert.equal(verdict.ok, false);
  assert.match(verdict.problems.join("\n"), /운영 시험으로 풀 수 없습니다: 이미 릴리스된 마이그레이션을 고쳤다/u);
});

test("PR 검사는 base와 병합 커밋 사이에 새로 더한 마이그레이션만 읽고, 기록은 같은 커밋의 tree에서 읽는다 — CI 진입점과 같은 범위", async () => {
  const shown = [];
  const git = (args) => {
    if (args.includes("diff")) return ["A", INDEX.path, "A", "packages/db/drizzle/20991231000300_big_index/snapshot.json", ""].join("\0");
    if (args.includes("ls-tree")) return "";
    if (args[0] === "show") {
      shown.push(args[1]);
      return INDEX.sql;
    }
    throw new Error(`예상하지 못한 git 호출: ${args.join(" ")}`);
  };
  const { changes, safety } = await judgeMigrationRange({ base: "HEAD^1", head: "HEAD", git });

  assert.deepEqual(shown, [`HEAD:${INDEX.path}`]);
  const records = recordsFor([INDEX]);
  const judge = (recordOf) => judgeMigrationProof({ safety, migrations: changes.migrations, recordOf, now: NOW });
  assert.equal(judge(() => null).ok, false);
  assert.equal(judge((folder) => records.get(folder) ?? null).ok, true);
});

test("시험으로 풀 수 없는 이유만 있으면 만들 명령을 내지 않는다 — 기록이 빠진 마이그레이션이 없다", async () => {
  const verdict = await verdictOf([], new Map(), { modifiedExisting: ["packages/db/drizzle/20261209194005_value_check_replay/migration.sql"] });

  assert.equal(verdict.ok, false);
  assert.doesNotMatch(describeProofVerdict(verdict), /workflow:migration-rehearsal/u);
});

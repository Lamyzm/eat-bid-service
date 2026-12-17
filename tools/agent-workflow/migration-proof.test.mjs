import assert from "node:assert/strict";
import test from "node:test";

import { describeProofVerdict, judgeMigrationProof, proofTemplate, readMigrationProof } from "./migration-proof.mjs";
import { judgeMigrationRange } from "./migration-range.mjs";
import { judgeMigrationSafety } from "./migration-safety.mjs";

const NOW = Date.parse("2026-12-11T16:00+09:00");
const DROP = { path: "packages/db/drizzle/20991231000200_drop_old/migration.sql", sql: `DROP TABLE "core"."old"` };
const INDEX = { path: "packages/db/drizzle/20991231000300_big_index/migration.sql", sql: `CREATE INDEX "i" ON "core"."auction_revision" ("x")` };
const ADD = { path: "packages/db/drizzle/20991231000100_new_table/migration.sql", sql: `CREATE TABLE "app"."seat" ("id" bigint PRIMARY KEY)` };

const proof = (lines = {}) => {
  const fields = {
    마이그레이션: "`20991231000200_drop_old`",
    시각: "2026-12-11T15:20+09:00",
    역할: "eatbid_migrator",
    "걸린 시간": "3.4초",
    결과: "ROLLBACK 확인, 권한·소유자 오류 없음",
    ...lines,
  };
  return ["Closes #851", "", "## 운영 마이그레이션 시험", "", ...Object.entries(fields).map(([label, value]) => `- ${label}: ${value}`), "", "## 검증", "- 실행: 없음"].join("\n");
};
const verdictOf = async (migrations, body, extra = {}) =>
  judgeMigrationProof({ safety: await judgeMigrationSafety({ migrations, ...extra }), body, now: NOW });

test("추가만 하는 마이그레이션은 지금처럼 증거 없이 통과한다", async () => {
  const verdict = await verdictOf([ADD], "Closes #1");

  assert.equal(verdict.applies, false);
  assert.equal(verdict.ok, true);
  assert.match(describeProofVerdict(verdict), /보지 않습니다/u);
});

test("위험 마이그레이션이 든 PR에 증거 절이 없으면 실패하고, 채울 꼴을 그 폴더 이름으로 보인다", async () => {
  const verdict = await verdictOf([ADD, DROP], "Closes #1");

  assert.equal(verdict.ok, false);
  assert.match(verdict.problems.join("\n"), /`## 운영 마이그레이션 시험` 절이 없습니다/u);
  const text = describeProofVerdict(verdict);
  assert.match(text, /core\.old/u);
  assert.match(text, /- 마이그레이션: `20991231000200_drop_old`/u);
  assert.match(text, /main-authority-cutover\.md/u);
});

test("증거 절이 위험 마이그레이션을 모두 가리키고 칸이 맞으면 통과한다", async () => {
  const verdict = await verdictOf([ADD, DROP], proof());

  assert.equal(verdict.applies, true);
  assert.deepEqual(verdict.problems, []);
  assert.equal(verdict.ok, true);
  assert.match(describeProofVerdict(verdict), /자동 릴리스가 이 문장으로 보류되지 않습니다/u);
});

test("위험 마이그레이션이 둘이면 증거 절이 둘 다 적어야 한다 — 하나만 시험한 기록으로 다른 하나를 넘기지 않는다", async () => {
  const one = await verdictOf([DROP, INDEX], proof());
  assert.equal(one.ok, false);
  assert.match(one.problems.join("\n"), /`20991231000300_big_index`이 없습니다/u);

  const both = await verdictOf([DROP, INDEX], proof({ 마이그레이션: "`20991231000200_drop_old`, `20991231000300_big_index`" }));
  assert.equal(both.ok, true);
});

test("시각·역할·걸린 시간·ROLLBACK 칸이 비거나 틀리면 칸마다 고칠 것을 알려 준다", async () => {
  const cases = [
    [{ 시각: "2026-12-11 15:20" }, /시간대를 붙인 시험 시각/u],
    [{ 시각: "2026-12-12T15:20+09:00" }, /지금보다 뒤/u],
    [{ 역할: "eatbid" }, /eatbid_migrator/u],
    [{ "걸린 시간": "금방" }, /단위를 붙인 수/u],
    [{ 결과: "적용함" }, /ROLLBACK/u],
    [{ 마이그레이션: "<마이그레이션 폴더 이름>" }, /폴더 이름을 적으세요/u],
  ];
  for (const [lines, expected] of cases) {
    const verdict = await verdictOf([DROP], proof(lines));
    assert.equal(verdict.ok, false, JSON.stringify(lines));
    assert.match(verdict.problems.join("\n"), expected, JSON.stringify(lines));
  }
});

test("걸린 시간은 초·ms·분 단위를 받고, 시각은 UTC Z도 받는다", () => {
  for (const duration of ["3.4초", "850ms", "12 s", "2분 10초", "1.5min"]) {
    const read = readMigrationProof(proof({ "걸린 시간": duration, 시각: "2026-12-11T06:20:00Z" }), { now: NOW });
    assert.deepEqual(read.problems, [], duration);
  }
});

test("이미 main에 있는 마이그레이션을 고친 PR은 증거가 있어도 실패한다 — 병합되면 자동 릴리스를 묶는다", async () => {
  const verdict = await verdictOf([], proof(), {
    modifiedExisting: ["packages/db/drizzle/20261209194005_value_check_replay/migration.sql"],
  });

  assert.equal(verdict.ok, false);
  assert.match(verdict.problems.join("\n"), /운영 시험으로 풀 수 없습니다: 이미 릴리스된 마이그레이션을 고쳤다/u);
});

test("실패 문구의 꼴을 채우지 않고 붙여 넣으면 빈칸을 증거로 받지 않는다", () => {
  const read = readMigrationProof(proofTemplate(["20991231000200_drop_old"]), { now: NOW });

  assert.deepEqual(read.migrations, ["20991231000200_drop_old"]);
  assert.equal(read.problems.length, 3);
  assert.match(read.problems.join("\n"), /시각.*걸린 시간.*ROLLBACK/su);
});

test("PR 검사는 base와 병합 커밋 사이에 새로 더한 마이그레이션만 읽어 판정한다 — CI 진입점과 같은 범위 읽기", async () => {
  const shown = [];
  const git = (args) => {
    if (args.includes("diff")) return ["A", DROP.path, "A", "packages/db/drizzle/20991231000200_drop_old/snapshot.json", ""].join("\0");
    if (args.includes("ls-tree")) return "";
    if (args[0] === "show") {
      shown.push(args[1]);
      return DROP.sql;
    }
    throw new Error(`예상하지 못한 git 호출: ${args.join(" ")}`);
  };
  const { safety } = await judgeMigrationRange({ base: "HEAD^1", head: "HEAD", git });

  assert.deepEqual(shown, [`HEAD:${DROP.path}`]);
  assert.equal(judgeMigrationProof({ safety, body: "Closes #1", now: NOW }).ok, false);
  assert.equal(judgeMigrationProof({ safety, body: proof(), now: NOW }).ok, true);
});

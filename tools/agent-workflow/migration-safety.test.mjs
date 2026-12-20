import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { judgeMigrationSafety } from "./migration-safety.mjs";

const judge = (sql, extra = {}) => judgeMigrationSafety({ migrations: [{ path: "m", sql }], ...extra });
const held = async (sql, extra) => {
  const verdict = await judge(sql, extra);
  assert.equal(verdict.safe, false, `보류여야 한다: ${sql}`);
  return verdict.reasons.join("\n");
};
const auto = async (sql, extra) => assert.deepEqual(await judge(sql, extra), { safe: true, reasons: [], findings: [] }, `자동이어야 한다: ${sql}`);

test("새 표·스키마·view·함수·권한과 새 표에 대한 제약·색인·트리거·행 넣기는 자동으로 낸다", async () => {
  await auto(`CREATE SCHEMA "lab";--> statement-breakpoint
CREATE TABLE "app"."seat" ("id" bigint PRIMARY KEY, "note" text);--> statement-breakpoint
ALTER TABLE "app"."seat" ADD CONSTRAINT "seat_ws_fkey" FOREIGN KEY ("id") REFERENCES "core"."auction_revision"("id");--> statement-breakpoint
CREATE INDEX "seat_note_idx" ON "app"."seat" ("note");--> statement-breakpoint
CREATE FUNCTION "app"."f"() RETURNS trigger AS $$ BEGIN RETURN NEW; END $$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER "t" BEFORE INSERT ON "app"."seat" FOR EACH ROW EXECUTE FUNCTION "app"."f"();--> statement-breakpoint
INSERT INTO "app"."seat" VALUES (1, 'x');--> statement-breakpoint
CREATE OR REPLACE VIEW "ingest"."coverage" AS SELECT 1;--> statement-breakpoint
GRANT SELECT ON "app"."seat" TO eatbid_api;--> statement-breakpoint
COMMENT ON TABLE "app"."seat" IS 'x'`);
});

test("기존 큰 표에도 열 더하기(기본값 없음·상수·now())와 not valid 제약은 자동으로 낸다", async () => {
  await auto(`ALTER TABLE "core"."auction_revision" ADD COLUMN "note" text;
ALTER TABLE "core"."auction_revision" ADD COLUMN "flag" boolean DEFAULT false NOT NULL;
ALTER TABLE "core"."auction_revision" ADD COLUMN "seen_at" timestamptz DEFAULT now();
ALTER TABLE "core"."auction_revision" ADD COLUMN "kind" text DEFAULT 'a'::text;
ALTER TABLE "core"."auction_revision" ADD CONSTRAINT "c" CHECK (x > 0) NOT VALID`);
});

test("지우기·타입 바꾸기·이름 바꾸기·파티션·행 고치기·전체 지우기는 표 크기와 무관하게 사람에게 넘긴다", async () => {
  assert.match(await held(`ALTER TABLE "app"."seat" DROP COLUMN "note"`), /열 note을 지운다/u);
  assert.match(await held(`DROP TABLE "app"."seat"`), /지운다/u);
  assert.match(await held(`ALTER TABLE "ingest"."run" ALTER COLUMN "sha" SET DATA TYPE varchar(64)`), /타입을 바꾼다/u);
  assert.match(await held(`ALTER TABLE "app"."seat" RENAME COLUMN "a" TO "b"`), /이름을 바꾼다/u);
  assert.match(await held(`ALTER TABLE "core"."bid_submission" DETACH PARTITION "core"."bid_submission_2015"`), /파티션/u);
  assert.match(await held(`CREATE TABLE "core"."bid_submission_2031" PARTITION OF "core"."bid_submission" FOR VALUES FROM (1) TO (2)`), /파티션/u);
  assert.match(await held(`UPDATE "app"."seat" SET note = null`), /고치거나 지운다/u);
  assert.match(await held(`DELETE FROM "app"."seat"`), /고치거나 지운다/u);
  assert.match(await held(`TRUNCATE "core"."code_label_observation"`), /모두 지운다/u);
  assert.match(await held(`ALTER TABLE "app"."seat" DROP CONSTRAINT "seat_unique"`), /제약 seat_unique을 지운다/u);
});

test("같은 이름·같은 종류로 다시 더하는 제약과 다시 만드는 view는 교체로 보지만, 큰 표의 새 CHECK 확인은 사람에게 넘긴다", async () => {
  const priorSql = [
    `CREATE TABLE "mart"."build" ("mart_name" text, CONSTRAINT "mart_build_name_allowed" CHECK (true), CONSTRAINT "a_check" CHECK (true), CONSTRAINT "build_pk" PRIMARY KEY ("mart_name"));
ALTER TABLE "core"."auction_revision_code_value" ADD CONSTRAINT "role_allowed" CHECK (true)`,
  ];
  await auto(`ALTER TABLE "mart"."build" DROP CONSTRAINT "mart_build_name_allowed", ADD CONSTRAINT "mart_build_name_allowed" CHECK ("mart_name" in ('a'))`, { priorSql });
  await auto(`DROP VIEW "ingest"."backfill_coverage";--> statement-breakpoint
CREATE VIEW "ingest"."backfill_coverage" AS SELECT 1`);
  assert.match(
    await held(`ALTER TABLE "core"."auction_revision_code_value" DROP CONSTRAINT "role_allowed", ADD CONSTRAINT "role_allowed" CHECK ("role" in ('a'))`, { priorSql }),
    /큰 표 core\.auction_revision_code_value에 제약을 더한다/u,
  );
  // 다른 이름으로 더하거나, 같은 이름이라도 종류가 바뀌면(PK → CHECK) 교체가 아니다.
  assert.match(await held(`ALTER TABLE "mart"."build" DROP CONSTRAINT "a_check";
ALTER TABLE "mart"."build" ADD CONSTRAINT "b_check" CHECK (true)`, { priorSql }), /제약 a_check을 지운다/u);
  assert.match(await held(`ALTER TABLE "mart"."build" DROP CONSTRAINT "build_pk", ADD CONSTRAINT "build_pk" CHECK (true)`, { priorSql }), /제약 build_pk을 지운다/u);
  assert.match(await held(`ALTER TABLE "mart"."build" DROP CONSTRAINT "mart_build_name_allowed" CASCADE, ADD CONSTRAINT "mart_build_name_allowed" CHECK (true)`, { priorSql }), /지운다/u);
  // view를 다시 만들지 않거나, 여러 view를 한 번에·cascade로 지우면 교체가 아니다.
  assert.match(await held(`DROP VIEW "ingest"."a";--> statement-breakpoint
CREATE VIEW "ingest"."b" AS SELECT 1`), /지운다/u);
  assert.match(await held(`DROP VIEW "ingest"."a", "ingest"."b";--> statement-breakpoint
CREATE VIEW "ingest"."a" AS SELECT 1`), /지운다/u);
  assert.match(await held(`DROP VIEW "ingest"."a" CASCADE;--> statement-breakpoint
CREATE VIEW "ingest"."a" AS SELECT 1`), /지운다/u);
  // 만든 뒤 지우는 순서는 교체가 아니다.
  assert.match(await held(`CREATE OR REPLACE VIEW "ingest"."a" AS SELECT 1;--> statement-breakpoint
DROP VIEW "ingest"."a"`), /지운다/u);
});

test("표 전체를 훑는 연산은 작다고 적어 둔 표에서만 자동으로 내고, 목록에 없는 표는 크다고 본다", async () => {
  await auto(`CREATE INDEX "n_idx" ON "monitoring"."notification" ("kind")`);
  await auto(`ALTER TABLE "mart"."build" ADD CONSTRAINT "c" CHECK (true)`);
  await auto(`ALTER TABLE "app"."account_pass" ALTER COLUMN "x" SET NOT NULL`);
  await auto(`INSERT INTO "app"."account_pass_event" SELECT * FROM "app"."account_pass"`);
  assert.match(await held(`CREATE INDEX "r_idx" ON "core"."auction_revision" ("attempt_id")`), /큰 표 core\.auction_revision에 색인/u);
  assert.match(await held(`ALTER TABLE "core"."auction_revision" ALTER COLUMN "x" SET NOT NULL`), /not null/u);
  assert.match(await held(`ALTER TABLE "mart"."new_big_table" ADD CONSTRAINT "u" UNIQUE ("x")`), /큰 표 mart\.new_big_table/u);
  assert.match(await held(`ALTER TABLE "core"."auction_revision" VALIDATE CONSTRAINT "c"`), /제약을 확인한다/u);
  // 새 표에 넣더라도 큰 표를 읽으면 마이그레이션 트랜잭션이 길어진다.
  assert.match(await held(`CREATE TABLE "app"."seat" ("id" bigint);
INSERT INTO "app"."seat" SELECT id FROM "core"."auction_revision"`), /큰 표 core\.auction_revision를 읽어 넣는다/u);
  assert.match(await held(`INSERT INTO "app"."x" SELECT * FROM (SELECT id FROM "core"."bid_submission") s`), /core\.bid_submission/u);
});

test("표를 다시 쓰거나 기존 행에서 실패할 열 더하기와 판정할 수 없는 문장은 사람에게 넘긴다", async () => {
  assert.match(await held(`ALTER TABLE "core"."x" ADD COLUMN "id" bigserial`), /serial/u);
  assert.match(await held(`ALTER TABLE "core"."x" ADD COLUMN "u" uuid DEFAULT gen_random_uuid()`), /휘발성/u);
  assert.match(await held(`ALTER TABLE "core"."x" ADD COLUMN "n" integer NOT NULL`), /기본값 없는 not null/u);
  assert.match(await held(`ALTER TABLE "core"."x" ADD COLUMN "g" integer GENERATED ALWAYS AS (1) STORED`), /generated/u);
  assert.match(await held(`DO $$ BEGIN PERFORM 1; END $$`), /판정할 수 없는 문장\(DoStmt\)/u);
  assert.match(await held(`SELECT 1`), /판정할 수 없는 문장/u);
  assert.match(await held(`CREATE TABLE "app"."copy" AS SELECT * FROM "app"."seat"`), /CreateTableAsStmt/u);
  assert.match(await held(`CREATE INDEX CONCURRENTLY "i" ON "core"."x" ("y")`), /concurrently/u);
  assert.match(await held(`this is not sql`), /읽지 못했다/u);
});

test("2026-12-10 반증 리뷰가 찾은 우회는 모두 사람에게 간다", async () => {
  // #1 E'' 문자열 안의 \'가 문장 경계를 속여 뒤 문장을 숨기던 것.
  assert.match(await held(`CREATE TABLE "app"."x" ("a" text DEFAULT E'\\'');
DROP TABLE "core"."auction_revision"`), /지운다/u);
  // #2 열 더하기 뒤에 붙은 다른 하위 명령도 각각 판정한다.
  assert.match(await held(`ALTER TABLE "core"."x" ADD COLUMN "a" text, DROP COLUMN "b"`), /열 b을 지운다/u);
  assert.match(await held(`ALTER TABLE "core"."x" ADD COLUMN "a" text, ALTER COLUMN "c" TYPE bigint`), /타입을 바꾼다/u);
  // #3 권한 회수·행 보안·트리거 끄기.
  assert.match(await held(`REVOKE SELECT ON "app"."seat" FROM eatbid_api`), /권한을 회수한다/u);
  assert.match(await held(`GRANT eatbid_owner TO eatbid_api`), /판정할 수 없는 문장\(GrantRoleStmt\)/u);
  assert.match(await held(`GRANT SELECT ON "app"."seat" TO eatbid_api WITH GRANT OPTION`), /grant option/u);
  assert.match(await held(`ALTER TABLE "app"."seat" ENABLE ROW LEVEL SECURITY`), /하위 명령 AT_EnableRowSecurity/u);
  assert.match(await held(`ALTER TABLE "app"."seat" DISABLE TRIGGER ALL`), /하위 명령/u);
  assert.match(await held(`CREATE POLICY "p" ON "app"."seat" USING (true)`), /판정할 수 없는 문장\(CreatePolicyStmt\)/u);
  // #4 이름이 같다고 교체가 아니다 — 다른 표의 색인, 함수, 트리거, 여러 객체 지우기.
  assert.match(await held(`DROP INDEX "app"."seat_note_idx";
CREATE INDEX "seat_note_idx" ON "app"."other" ("note")`), /지운다/u);
  assert.match(await held(`DROP FUNCTION "app"."f"(integer);
CREATE FUNCTION "app"."f"(text) RETURNS int AS $$ SELECT 1 $$ LANGUAGE sql`), /지운다/u);
  assert.match(await held(`DROP TRIGGER "t" ON "app"."seat"`), /지운다/u);
  // #5 if not exists는 새 표로 치지 않는다 — 이미 있는 큰 표일 수 있다.
  assert.match(await held(`CREATE TABLE IF NOT EXISTS "core"."auction_revision" ("id" bigint);
CREATE INDEX "i" ON "core"."auction_revision" ("id")`), /큰 표 core\.auction_revision에 색인/u);
  // #6 열에 붙은 UNIQUE·CHECK·REFERENCES, 문자열 안의 'not valid'.
  assert.match(await held(`ALTER TABLE "core"."auction_revision" ADD COLUMN "k" text UNIQUE`), /제약 붙은 열/u);
  assert.match(await held(`ALTER TABLE "core"."auction_revision" ADD COLUMN "k" bigint REFERENCES "app"."seat"("id")`), /제약 붙은 열/u);
  assert.match(await held(`ALTER TABLE "core"."auction_revision" ADD CONSTRAINT "c" CHECK (note <> 'not valid')`), /제약을 더한다/u);
  // #7 여러 기본값 중 하나만 휘발성이어도 잡는다.
  assert.match(await held(`ALTER TABLE "core"."x" ADD COLUMN "a" int DEFAULT 1, ADD COLUMN "b" uuid DEFAULT gen_random_uuid()`), /휘발성/u);
  assert.match(await held(`ALTER TABLE "core"."x" ADD COLUMN "a" timestamptz DEFAULT clock_timestamp()`), /휘발성/u);
  // #8 새 extension은 사람에게, 이미 만든 extension의 if not exists는 그대로 낸다.
  assert.match(await held(`CREATE EXTENSION IF NOT EXISTS "btree_gist"`), /extension btree_gist/u);
  await auto(`CREATE EXTENSION IF NOT EXISTS "btree_gist"`, { priorSql: [`CREATE EXTENSION IF NOT EXISTS "btree_gist"`] });
  // #9 시퀀스·함수 이름 바꾸기·시퀀스 되감기, on conflict do update, 기존 표에 트리거.
  assert.match(await held(`ALTER SEQUENCE "app"."s" RESTART WITH 1`), /판정할 수 없는 문장\(AlterSeqStmt\)/u);
  assert.match(await held(`ALTER SEQUENCE "app"."s" RENAME TO "t"`), /이름을 바꾼다/u);
  assert.match(await held(`ALTER FUNCTION "app"."f"() RENAME TO "g"`), /이름을 바꾼다/u);
  assert.match(await held(`INSERT INTO "app"."seat" VALUES (1) ON CONFLICT ("id") DO UPDATE SET note = 'x'`), /on conflict do update/u);
  await auto(`INSERT INTO "app"."seat" VALUES (1) ON CONFLICT DO NOTHING`);
  assert.match(await held(`CREATE TRIGGER "t" BEFORE INSERT ON "app"."seat" FOR EACH ROW EXECUTE FUNCTION "app"."f"()`), /트리거를 단다/u);
  // 이미 있는 함수 바꾸기 — 그 함수를 부르는 트리거의 쓰기 의미가 바뀐다.
  assert.match(await held(`CREATE OR REPLACE FUNCTION "ingest"."guard"() RETURNS trigger AS $$ BEGIN RETURN NULL; END $$ LANGUAGE plpgsql`), /함수를 바꾼다/u);
  // enum 값 이름 바꾸기.
  assert.match(await held(`ALTER TYPE "app"."kind" RENAME VALUE 'a' TO 'b'`), /enum 값 이름/u);
});

test("이미 릴리스된 마이그레이션을 고쳤거나 SQL을 읽지 못했으면 내용과 무관하게 사람에게 넘긴다", async () => {
  const modified = await judge("CREATE TABLE a (x int)", { modifiedExisting: ["packages/db/drizzle/20261209194005_value_check_replay/migration.sql"] });
  assert.equal(modified.safe, false);
  assert.match(modified.reasons[0], /이미 릴리스된 마이그레이션을 고쳤다/u);

  const unreadable = await judge("CREATE TABLE a (x int)", { unreadable: ["packages/db/drizzle/20991231000000_x/migration.sql"] });
  assert.equal(unreadable.safe, false);
  assert.match(unreadable.reasons[0], /읽지 못했다/u);
  // 이 둘은 운영 되감기 시험으로 풀 수 없는 이유라 경로를 붙이지 않는다(ADR 0119 결정 3).
  assert.deepEqual([...modified.findings, ...unreadable.findings].map(({ path }) => path), [null, null]);
});

test("문장에서 나온 이유는 그 문장이 든 마이그레이션 경로를 함께 낸다 — 병합 전 운영 시험 증거가 이 경로로 짝지어진다", async () => {
  const verdict = await judgeMigrationSafety({
    migrations: [
      { path: "packages/db/drizzle/20991231000100_ok/migration.sql", sql: `CREATE TABLE "app"."a" ("x" int)` },
      { path: "packages/db/drizzle/20991231000200_drop/migration.sql", sql: `DROP TABLE "core"."x"` },
      { path: "packages/db/drizzle/20991231000300_bad/migration.sql", sql: "this is not sql" },
    ],
  });

  assert.deepEqual(
    verdict.findings.map(({ path }) => path).sort(),
    ["packages/db/drizzle/20991231000200_drop/migration.sql", "packages/db/drizzle/20991231000300_bad/migration.sql"],
  );
  assert.deepEqual(verdict.reasons, verdict.findings.map(({ reason }) => reason));
});

test("저장소의 지난 마이그레이션 중 운영을 실제로 멈추게 했거나 옛 server를 깨는 것은 모두 사람에게 간다", async () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), "../../packages/db/drizzle");
  const names = readdirSync(root).filter((name) => /^\d{14}_/u.test(name)).sort();
  const sqlOf = (name) => readFileSync(join(root, name, "migration.sql"), "utf8");
  const verdictOf = (name) =>
    judgeMigrationSafety({ migrations: [{ path: name, sql: sqlOf(name) }], priorSql: names.filter((other) => other < name).map(sqlOf) });
  // 2026-10-07 v0.1.64~66 사고 묶음과 열 삭제·큰 표 색인. 어느 하나라도 자동으로 나가면 판정기가 무너진 것이다.
  for (const name of [
    "20261007034442_bid_submission_year_partitions",
    "20261007065736_drop_legacy_public_tables",
    "20261007070200_auction_revision_drop_source_payload",
    "20261007072638_drop_supplier_label_observations",
    "20261105071440_auth_account_drop_issuer",
    "20261208091228_auction_revision_attempt_latest_index",
  ]) {
    assert.equal((await verdictOf(name)).safe, false, name);
  }
  // 새 표·열과 같은 이름 제약·view 교체뿐인 최근 마이그레이션은 자동으로 나가야 이 변경의 값어치가 있다.
  for (const name of [
    "20261209073029_bid_display_record_supplier",
    "20261209113446_operator_event",
    "20261209124135_publication_projecting_checkpoint",
    "20261209194005_value_check_replay",
  ]) {
    assert.deepEqual(await verdictOf(name), { safe: true, reasons: [], findings: [] }, name);
  }
});

test("이유마다 종류를 붙인다 — 추가만 하는 잠금·훑기는 lock, 지우기·이름·타입·행 고치기·권한·판정 불가는 human(ADR 0130)", async () => {
  const kinds = async (sql, extra) => (await judge(sql, extra)).findings.map(({ kind }) => kind);
  for (const sql of [
    `CREATE INDEX "i" ON "core"."auction_revision" ("x")`,
    `ALTER TABLE "core"."auction_revision" ALTER COLUMN "x" SET NOT NULL`,
    `ALTER TABLE "core"."auction_revision" ADD CONSTRAINT "c" CHECK ("x" > 0)`,
    `ALTER TABLE "core"."auction_revision" VALIDATE CONSTRAINT "c"`,
    `ALTER TABLE "core"."auction_revision" ADD COLUMN "n" bigserial`,
    `ALTER TABLE "core"."auction_revision" ADD COLUMN "u" uuid DEFAULT gen_random_uuid()`,
    `ALTER TABLE "core"."auction_revision" ADD COLUMN "r" bigint REFERENCES "core"."x"("id")`,
    `INSERT INTO "app"."seat" SELECT 1 FROM "core"."bid_submission"`,
  ]) {
    assert.deepEqual(await kinds(sql), ["lock"], sql);
  }
  for (const sql of [
    `DROP TABLE "core"."old"`,
    `ALTER TABLE "core"."auction_revision" DROP COLUMN "x"`,
    `ALTER TABLE "core"."auction_revision" ALTER COLUMN "x" TYPE bigint`,
    `ALTER TABLE "core"."x" RENAME TO "y"`,
    `UPDATE "core"."x" SET "a" = 1`,
    `REVOKE SELECT ON "app"."seat" FROM eatbid_api`,
    `ALTER TABLE "core"."auction_revision" ADD COLUMN "z" text NOT NULL`,
    `CREATE INDEX CONCURRENTLY "i" ON "core"."auction_revision" ("x")`,
    `SELEC 1`,
  ]) {
    assert.deepEqual(await kinds(sql), ["human"], sql);
  }
  const modified = await judgeMigrationSafety({ migrations: [], modifiedExisting: ["packages/db/drizzle/x/migration.sql"] });
  assert.deepEqual(modified.findings.map(({ kind }) => kind), ["human"]);
});

test("행 넣기 안에 숨은 지우기·고치기와 마이그레이션 함수 호출은 사람에게 넘긴다 — 겉이 INSERT여도 기존 표를 바꿀 수 있다", async () => {
  const cases = [
    `WITH d AS (DELETE FROM "core"."auction_revision" RETURNING id) INSERT INTO "app"."seat" SELECT 1`,
    `WITH d AS (DELETE FROM "core"."auction_revision" RETURNING id) INSERT INTO "app"."seat" SELECT id FROM d`,
    `WITH u AS (UPDATE "core"."organization" SET name = 'x' RETURNING id) INSERT INTO "app"."seat" SELECT id FROM u`,
    `CREATE TABLE "app"."t" ("id" bigint);--> statement-breakpoint\nWITH d AS (DELETE FROM "core"."x" RETURNING 1) UPDATE "app"."t" SET "id" = 1`,
  ];
  for (const sql of cases) {
    const verdict = await judge(sql);
    assert.deepEqual(verdict.findings.map(({ kind }) => kind), ["human"], sql);
    assert.match(verdict.reasons.join("\n"), /WITH 절이나 하위 질의에서 행을/u, sql);
  }
  const wipe = await judge(`CREATE FUNCTION app.wipe() RETURNS int LANGUAGE sql AS $$ DELETE FROM core.x RETURNING 1 $$;--> statement-breakpoint
INSERT INTO "app"."seat" SELECT app.wipe()`);
  assert.match(wipe.reasons.join("\n"), /본문을 읽지 못하는 함수를 부른다\(app\.wipe\)/u);
  // 이름만 적어 불러도, 직전 릴리스까지 만든 함수면 같다.
  const prior = await judge(`INSERT INTO "app"."seat" SELECT wipe()`, { priorSql: [`CREATE FUNCTION app.wipe() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$`] });
  assert.match(prior.reasons.join("\n"), /\(wipe\)/u);
  // 내장 함수와 SELECT만 하는 WITH 절은 그대로 자동이고, WITH 이름을 큰 표로 잘못 보지 않는다.
  await auto(`INSERT INTO "app"."seat" SELECT now(), gen_random_uuid()`);
  await auto(`WITH s AS (SELECT 1 AS id) INSERT INTO "app"."seat" SELECT id FROM s`);
  assert.deepEqual((await judge(`WITH s AS (SELECT id FROM "core"."bid_submission") INSERT INTO "app"."seat" SELECT id FROM s`)).reasons, [
    "m: 큰 표 core.bid_submission를 읽어 넣는다(backfill은 마이그레이션 밖에서 나눠 한다)",
  ]);
});

test("기존 표의 열 기본값·CHECK·색인 식이 마이그레이션 함수를 부르면 사람에게 넘긴다 — 함수가 행마다 돌아 본문이 지우기일 수 있다", async () => {
  const fn = `CREATE FUNCTION app.wipe() RETURNS int LANGUAGE sql AS $$ DELETE FROM core.x RETURNING 1 $$;--> statement-breakpoint\n`;
  for (const sql of [
    `ALTER TABLE "core"."auction_revision" ADD COLUMN "w" int DEFAULT app.wipe()`,
    `ALTER TABLE "monitoring"."notification" ADD COLUMN "w" int DEFAULT app.wipe()`,
    `ALTER TABLE "core"."auction_revision" ADD CONSTRAINT "c" CHECK (app.wipe() > 0)`,
    `ALTER TABLE "monitoring"."notification" ADD CONSTRAINT "c" CHECK (app.wipe() > 0)`,
    `CREATE INDEX "i" ON "monitoring"."notification" ((app.wipe()))`,
  ]) {
    const verdict = await judge(`${fn}${sql}`);
    assert.deepEqual(verdict.findings.map(({ kind }) => kind), ["human"], sql);
    assert.match(verdict.reasons.join("\n"), /본문을 읽지 못하는 함수를 부른다\(app\.wipe\)/u, sql);
  }
  // 새 표는 비어 있어 기본값·CHECK가 마이그레이션 때 돌지 않는다. 내장 함수 기본값도 그대로다.
  await auto(`${fn}CREATE TABLE "app"."t" ("w" int DEFAULT app.wipe(), CHECK (app.wipe() > 0))`);
  await auto(`ALTER TABLE "monitoring"."notification" ADD COLUMN "at" timestamptz DEFAULT now()`);
});

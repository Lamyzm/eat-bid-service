import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { judgeMigrationSafety, splitStatements } from "./migration-safety.mjs";

const judge = (sql, extra = {}) => judgeMigrationSafety({ migrations: [{ path: "m", sql }], ...extra });
const held = (sql) => {
  const verdict = judge(sql);
  assert.equal(verdict.safe, false, `보류여야 한다: ${sql}`);
  return verdict.reasons.join("\n");
};
const auto = (sql) => assert.deepEqual(judge(sql), { safe: true, reasons: [] }, `자동이어야 한다: ${sql}`);

test("문장 나누기는 Drizzle 구분 주석·일반 주석·문자열·달러 인용 안의 세미콜론을 건너뛴다", () => {
  assert.deepEqual(
    splitStatements(`create table a (x text default ';');--> statement-breakpoint
-- 주석; 안의 세미콜론
create function f() returns int as $$ begin return 1; end $$ language plpgsql;
/* 막 ; 주석 */ grant select on a to r`),
    [
      "create table a (x text default ';')",
      "create function f() returns int as $$ begin return 1; end $$ language plpgsql",
      "grant select on a to r",
    ],
  );
});

test("새 표·스키마·view·함수·권한과 새 표에 대한 제약·색인·행 넣기는 자동으로 낸다", () => {
  auto(`CREATE TABLE "app"."seat" ("id" bigint PRIMARY KEY, "note" text);--> statement-breakpoint
ALTER TABLE "app"."seat" ADD CONSTRAINT "seat_ws_fkey" FOREIGN KEY ("id") REFERENCES "core"."auction_revision"("id");--> statement-breakpoint
CREATE INDEX "seat_note_idx" ON "app"."seat" ("note");--> statement-breakpoint
INSERT INTO "app"."seat" SELECT id, null FROM "core"."auction_revision";--> statement-breakpoint
CREATE OR REPLACE VIEW "ingest"."coverage" AS SELECT 1;--> statement-breakpoint
GRANT SELECT ON "app"."seat" TO eatbid_api;--> statement-breakpoint
COMMENT ON TABLE "app"."seat" IS 'x'`);
});

test("기존 큰 표에도 열 더하기(기본값 없음·상수·now())와 not valid 제약은 자동으로 낸다", () => {
  auto(`ALTER TABLE "core"."auction_revision" ADD COLUMN "note" text;
ALTER TABLE "core"."auction_revision" ADD COLUMN "flag" boolean DEFAULT false NOT NULL;
ALTER TABLE "core"."auction_revision" ADD COLUMN "seen_at" timestamptz DEFAULT now();
ALTER TABLE "core"."auction_revision" ADD CONSTRAINT "c" CHECK (x > 0) NOT VALID`);
});

test("지우기·타입 바꾸기·이름 바꾸기·파티션·행 고치기·전체 지우기는 표 크기와 무관하게 사람에게 넘긴다", () => {
  assert.match(held(`ALTER TABLE "app"."seat" DROP COLUMN "note"`), /열을 지운다/u);
  assert.match(held(`DROP TABLE "app"."seat"`), /지운다/u);
  assert.match(held(`ALTER TABLE "ingest"."run" ALTER COLUMN "sha" SET DATA TYPE varchar(64)`), /열 타입/u);
  assert.match(held(`ALTER TABLE "app"."seat" RENAME COLUMN "a" TO "b"`), /이름/u);
  assert.match(held(`ALTER TABLE "core"."bid_submission" DETACH PARTITION "core"."bid_submission_2015"`), /파티션/u);
  assert.match(held(`UPDATE "app"."seat" SET note = null`), /고치거나 지운다/u);
  assert.match(held(`DELETE FROM "app"."seat"`), /고치거나 지운다/u);
  assert.match(held(`TRUNCATE "core"."code_label_observation"`), /모두 지운다/u);
  assert.match(held(`ALTER TABLE "app"."seat" DROP CONSTRAINT "seat_unique"`), /제약을 지운다/u);
});

test("지웠다가 같은 이름으로 다시 만드는 제약·view·색인은 교체로 보지만, 큰 표의 새 CHECK 확인은 사람에게 넘긴다", () => {
  auto(`ALTER TABLE "mart"."build" DROP CONSTRAINT "mart_build_name_allowed", ADD CONSTRAINT "mart_build_name_allowed" CHECK ("mart_name" in ('a'))`);
  auto(`DROP VIEW "ingest"."backfill_coverage";--> statement-breakpoint
CREATE VIEW "ingest"."backfill_coverage" AS SELECT 1`);
  assert.match(
    held(`ALTER TABLE "core"."auction_revision_code_value" DROP CONSTRAINT "role_allowed", ADD CONSTRAINT "role_allowed" CHECK ("role" in ('a'))`),
    /큰 표 core\.auction_revision_code_value에 제약을 더한다/u,
  );
  assert.match(held(`ALTER TABLE "mart"."build" DROP CONSTRAINT "a_check";
ALTER TABLE "mart"."build" ADD CONSTRAINT "b_check" CHECK (true)`), /제약을 지운다/u);
});

test("표 전체를 훑는 연산은 작다고 적어 둔 표에서만 자동으로 내고, 목록에 없는 표는 크다고 본다", () => {
  auto(`CREATE INDEX "n_idx" ON "monitoring"."notification" ("kind")`);
  auto(`ALTER TABLE "mart"."build" ADD CONSTRAINT "c" CHECK (true)`);
  auto(`ALTER TABLE "app"."account_pass" ALTER COLUMN "x" SET NOT NULL`);
  auto(`INSERT INTO "app"."account_pass_event" SELECT * FROM "app"."account_pass"`);
  assert.match(held(`CREATE INDEX "r_idx" ON "core"."auction_revision" ("attempt_id")`), /큰 표 core\.auction_revision에 색인/u);
  assert.match(held(`ALTER TABLE "core"."auction_revision" ALTER COLUMN "x" SET NOT NULL`), /not null/u);
  assert.match(held(`ALTER TABLE "mart"."new_big_table" ADD CONSTRAINT "u" UNIQUE ("x")`), /큰 표 mart\.new_big_table/u);
  assert.match(held(`INSERT INTO "core"."bid_submission" SELECT * FROM "core"."bid_submission_old"`), /대량으로 쓴다/u);
});

test("표를 다시 쓰는 열 더하기와 판정할 수 없는 문장은 사람에게 넘긴다", () => {
  assert.match(held(`ALTER TABLE "core"."x" ADD COLUMN "id" bigserial`), /다시 쓰기/u);
  assert.match(held(`ALTER TABLE "core"."x" ADD COLUMN "u" uuid DEFAULT gen_random_uuid()`), /휘발성/u);
  assert.match(held(`DO $$ BEGIN PERFORM 1; END $$`), /판정할 수 없는 문장/u);
  assert.match(held(`SELECT 1`), /판정할 수 없는 문장/u);
  assert.match(held(`CREATE INDEX CONCURRENTLY "i" ON "core"."x" ("y")`), /concurrently/u);
});

test("이미 릴리스된 마이그레이션 SQL을 고쳤으면 내용과 무관하게 사람에게 넘긴다", () => {
  const verdict = judge("CREATE TABLE a (x int)", { modifiedExisting: ["packages/db/drizzle/20261209194005_value_check_replay/migration.sql"] });

  assert.equal(verdict.safe, false);
  assert.match(verdict.reasons[0], /이미 릴리스된 마이그레이션을 고쳤다/u);
});

test("저장소의 지난 마이그레이션 중 운영을 실제로 멈추게 했거나 옛 server를 깨는 것은 모두 사람에게 간다", () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), "../../packages/db/drizzle");
  const verdictOf = (name) => judgeMigrationSafety({ migrations: [{ path: name, sql: readFileSync(join(root, name, "migration.sql"), "utf8") }] });
  // 2026-10-07 v0.1.64~66 사고 묶음과 열 삭제·큰 표 색인. 어느 하나라도 자동으로 나가면 판정기가 무너진 것이다.
  for (const name of [
    "20261007034442_bid_submission_year_partitions",
    "20261007065736_drop_legacy_public_tables",
    "20261007070200_auction_revision_drop_source_payload",
    "20261007072638_drop_supplier_label_observations",
    "20261105071440_auth_account_drop_issuer",
    "20261208091228_auction_revision_attempt_latest_index",
  ]) {
    assert.equal(verdictOf(name).safe, false, name);
  }
  // 새 표와 작은 표 제약 교체뿐인 최근 마이그레이션은 자동으로 나가야 이 변경의 값어치가 있다.
  for (const name of ["20261209124135_publication_projecting_checkpoint", "20261209194005_value_check_replay", "20261209113446_operator_event"]) {
    assert.deepEqual(verdictOf(name), { safe: true, reasons: [] }, name);
  }
  assert.ok(readdirSync(root).length > 0);
});

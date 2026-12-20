import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { LOCK_BUDGET_MS } from "./migration-proof.mjs";
import {
  assertRehearsable,
  composeRecord,
  parseRehearsalOutput,
  readRehearsalRecord,
  rehearsalScript,
  REHEARSAL_DIR,
  sqlDigest,
} from "./migration-rehearsal.mjs";

const ROOT = join(import.meta.dirname, "..", "..");
const NOW = Date.parse("2026-12-21T12:00+09:00");
const INDEX = { folder: "20261220114652_results_others_opened_index", sql: `CREATE INDEX "org_round_summary_build_opened_idx" ON "mart"."org_round_summary" ("build_id","opened_at");` };
const TWO = {
  folder: "20991231000100_two",
  sql: `ALTER TABLE "core"."x" ADD COLUMN "a" text;--> statement-breakpoint\nCREATE INDEX "x_a" ON "core"."x" ("a");\n`,
};

/** psql `-f -`에 `\timing on`으로 돌린 출력 꼴이다. 2026-12-19 #1151 운영 시험 출력(BEGIN·SET·Time 줄·ROLLBACK)을 본떴다. */
function psqlOutput({ role = "eatbid_migrator", blocks = [[INDEX, ["1141.094"]]], tail = ["ROLLBACK", "Time: 5.999 ms", "eatbid-rehearsal done"] } = {}) {
  return [
    "Timing is on.",
    "BEGIN",
    "Time: 0.116 ms",
    "SET",
    "Time: 0.148 ms",
    "SET",
    "Time: 0.122 ms",
    " rehearsal_role  |         rehearsal_at",
    "-----------------+-------------------------------",
    ` ${role} | 2026-12-19 12:35:29.527873+00`,
    "(1 row)",
    "",
    "Time: 0.574 ms",
    ...blocks.flatMap(([{ folder, sql }, times]) => [
      `eatbid-rehearsal begin ${folder} ${sqlDigest(sql)}`,
      ...times.flatMap((time) => ["CREATE INDEX", `Time: ${time} ms (00:01.141)`]),
      `eatbid-rehearsal end ${folder}`,
    ]),
    ...tail,
  ].join("\n");
}

test("시험 스크립트는 한 트랜잭션에서 migrator 역할로 돌고 rollback으로 끝나며, 마이그레이션마다 SQL 해시 표식을 남긴다", () => {
  const script = rehearsalScript([INDEX, TWO]);

  assert.match(script, /^\\set ON_ERROR_STOP on$/mu);
  assert.match(script, /^\\timing on$/mu);
  assert.match(script, /^begin;\nset local lock_timeout = '2s';\nset local statement_timeout = '10s';\nset local role eatbid_migrator;$/mu);
  assert.ok(script.indexOf(INDEX.folder) < script.indexOf(TWO.folder), "적용 순서대로 돌린다");
  assert.match(script, new RegExp(`^\\\\echo eatbid-rehearsal begin ${TWO.folder} ${sqlDigest(TWO.sql)}$`, "mu"));
  assert.match(script, /^rollback;\n\\echo eatbid-rehearsal done\n$/mu);
  assert.doesNotMatch(script, /\bcommit\b/iu);
});

test("마지막 문장이 ;로 끝나지 않는 SQL은 스크립트를 만들지 않는다 — psql이 rollback까지 한 문장으로 읽는다", () => {
  assert.throws(() => rehearsalScript([{ folder: "f", sql: "CREATE INDEX i ON core.x (a)" }]), /;로 끝나지 않습니다/u);
  assert.doesNotThrow(() => rehearsalScript([{ folder: "f", sql: "CREATE INDEX i ON core.x (a);\n-- 끝 주석\n\n" }]));
  assert.throws(() => rehearsalScript([]), /없습니다/u);
});

test("psql 출력에서 표식 사이의 문장 시간만 더하고, 시험 역할과 시각을 첫 select 줄에서 읽는다", () => {
  const parsed = parseRehearsalOutput(psqlOutput({ blocks: [[INDEX, ["1141.094"]], [TWO, ["0.9", "12.5"]]] }));

  assert.deepEqual(parsed.problems, []);
  assert.equal(parsed.role, "eatbid_migrator");
  assert.equal(parsed.rehearsedAt, "2026-12-19T12:35:29.527873+00:00");
  assert.deepEqual(parsed.migrations, [
    { folder: INDEX.folder, sqlSha256: sqlDigest(INDEX.sql), statementsMs: 1141.094 },
    { folder: TWO.folder, sqlSha256: sqlDigest(TWO.sql), statementsMs: 13.4 },
  ]);
});

/** 2026-12-21 일회용 PostgreSQL 16(30만 행)에 생성 스크립트를 `psql -f -`로 돌린 실제 출력이다. */
const REAL_PSQL = [
  "Timing is on.", "BEGIN", "Time: 0.253 ms", "SET", "Time: 0.164 ms", "SET", "Time: 0.199 ms",
  " rehearsal_role  |         rehearsal_at         ",
  "-----------------+------------------------------",
  " eatbid_migrator | 2026-12-20 15:39:33.56948+00",
  "(1 row)", "", "Time: 0.741 ms",
  `eatbid-rehearsal begin ${INDEX.folder} ${sqlDigest(INDEX.sql)}`,
  "CREATE INDEX", "Time: 217.725 ms",
  `eatbid-rehearsal end ${INDEX.folder}`,
  "ROLLBACK", "Time: 3.748 ms", "eatbid-rehearsal done", "",
].join("\n");

test("실제 psql 16 출력에서 기록을 읽는다 — 권한 오류로 멈춘 출력은 그 오류와 끝 표식 없음만 든다", () => {
  const ok = parseRehearsalOutput(REAL_PSQL);
  assert.deepEqual(ok.problems, []);
  assert.equal(ok.rehearsedAt, "2026-12-20T15:39:33.56948+00:00");
  assert.deepEqual(ok.migrations, [{ folder: INDEX.folder, sqlSha256: sqlDigest(INDEX.sql), statementsMs: 217.725 }]);

  const stopped = REAL_PSQL.replace(/CREATE INDEX\nTime: 217\.725 ms[\s\S]*$/u, "psql:<stdin>:10: ERROR:  permission denied for schema mart\nTime: 0.294 ms\n");
  assert.deepEqual(parseRehearsalOutput(stopped).problems, [
    "psql이 오류를 냈습니다: psql:<stdin>:10: ERROR:  permission denied for schema mart",
    `${INDEX.folder}의 끝 표식이 없습니다. 그 마이그레이션 도중에 멈췄습니다.`,
    "마지막 ROLLBACK을 확인하지 못했습니다. 시험은 rollback으로 끝나야 합니다.",
  ]);
});

test("오류·다른 역할·끝 표식 없음·ROLLBACK 없음이면 기록으로 쓰지 않고 까닭을 남긴다", () => {
  const cases = [
    [psqlOutput({ role: "eatbid" }), /eatbid_migrator이 아닙니다/u],
    [`${psqlOutput()}\npsql:<stdin>:12: ERROR:  permission denied for table org_round_summary`, /오류를 냈습니다/u],
    [psqlOutput({ tail: ["COMMIT", "eatbid-rehearsal done"] }), /ROLLBACK을 확인하지 못했습니다/u],
    [psqlOutput({ tail: ["ROLLBACK"] }), /ROLLBACK을 확인하지 못했습니다/u],
    [psqlOutput().split("\n").filter((line) => !line.includes("rehearsal end")).join("\n"), /끝 표식이 없습니다/u],
    ["Timing is on.\nBEGIN", /표식 줄을 찾지 못했습니다/u],
    [psqlOutput({ blocks: [[INDEX, []]] }), /문장 시간 줄\(`Time: … ms`\)을 찾지 못했습니다/u],
  ];
  for (const [output, expected] of cases) assert.match(parseRehearsalOutput(output).problems.join("\n"), expected);
});

test("SQL 해시는 CRLF와 끝 줄바꿈에 흔들리지 않고, 문장 글자가 하나라도 바뀌면 달라진다", () => {
  assert.equal(sqlDigest(`${TWO.sql.replaceAll("\n", "\r\n")}\r\n`), sqlDigest(TWO.sql.trim()));
  assert.notEqual(sqlDigest(INDEX.sql), sqlDigest(INDEX.sql.replace("opened_at", "opened_on")));
});

test("기록 파일은 쓴 그대로 읽히고, 칸이 틀리면 칸마다 고칠 것을 알려 준다", () => {
  const good = { sqlSha256: sqlDigest(INDEX.sql), rehearsedAt: "2026-12-19T12:35:29.527873+00:00", statementsMs: 1141.094 };
  const read = (record, sql = INDEX.sql) => readRehearsalRecord({ folder: INDEX.folder, text: typeof record === "string" ? record : JSON.stringify(record), sql, now: NOW });
  const base = JSON.parse(composeRecord(good));
  assert.deepEqual(read(composeRecord(good)).problems, []);
  assert.equal(read(composeRecord({ ...good, note: "옮김" })).record.note, "옮김");

  const cases = [
    [{ ...base, format: "v0" }, /format/u],
    [{ ...base, rehearsedAt: "2026-12-19 12:35" }, /시간대를 붙인/u],
    [{ ...base, rehearsedAt: "2026-12-22T00:00:00+09:00" }, /지금보다 뒤/u],
    [{ ...base, role: "eatbid" }, /eatbid_migrator/u],
    [{ ...base, statementsMs: "1.1초" }, /statementsMs/u],
    [{ ...base, result: "commit" }, /rollback/u],
    [{ ...base, sqlSha256: "abc" }, /sha256 hex/u],
    ["{", /JSON으로 읽지 못했습니다/u],
  ];
  for (const [record, expected] of cases) assert.match(read(record).problems.join("\n"), expected, JSON.stringify(record));
  assert.match(read(base, `${INDEX.sql} -- 바뀜`).problems.join("\n"), /해시가 다릅니다/u);
  assert.match(readRehearsalRecord({ folder: INDEX.folder, text: null, sql: INDEX.sql, now: NOW }).problems[0], /기록이 없습니다: packages\/db\/migration-rehearsals\//u);
});

test("저장소에 든 운영 시험 기록은 모두 칸이 맞고 지금 그 마이그레이션 SQL의 해시와 같다", () => {
  const files = readdirSync(join(ROOT, REHEARSAL_DIR)).filter((name) => name.endsWith(".json"));
  assert.ok(files.length > 0);
  for (const file of files) {
    const folder = file.replace(/\.json$/u, "");
    const sql = readFileSync(join(ROOT, "packages/db/drizzle", folder, "migration.sql"), "utf8");
    const { problems } = readRehearsalRecord({ folder, text: readFileSync(join(ROOT, REHEARSAL_DIR, file), "utf8"), sql, now: Date.now() });
    assert.deepEqual(problems, [], file);
  }
});

test("시험의 lock_timeout과 잠금 문턱은 migration Job의 시도당 잠금 시한과 같다 — 한쪽만 바꾸면 이 시험이 깨진다", () => {
  const source = readFileSync(join(ROOT, "packages/db/src/lock-retry.ts"), "utf8");
  const seconds = Number(source.match(/attemptLockTimeout: seconds\((\d+)\)/u)?.[1]);

  assert.equal(seconds * 1000, LOCK_BUDGET_MS);
  assert.match(rehearsalScript([INDEX]), new RegExp(`set local lock_timeout = '${seconds}s';`, "u"));
});

test("트랜잭션 제어 문장이 든 SQL은 시험 스크립트를 만들지 않는다 — 운영 시험이 중간에 커밋되면 rollback이 되돌리지 못한다", async () => {
  await assert.rejects(assertRehearsable([{ folder: "c", sql: `CREATE INDEX i ON core.x (a);\nCOMMIT;` }]), /트랜잭션 제어 문장/u);
  await assert.rejects(assertRehearsable([{ folder: "s", sql: `SAVEPOINT a;` }]), /트랜잭션 제어 문장/u);
  await assert.rejects(assertRehearsable([{ folder: "p", sql: `CREATE INDEX i ON` }]), /읽지 못해/u);
  // 함수 본문(`$$`)이나 문자열 안의 COMMIT은 문장이 아니다.
  await assert.doesNotReject(
    assertRehearsable([INDEX, { folder: "f", sql: `CREATE FUNCTION app.f() RETURNS text AS $$ SELECT 'COMMIT' $$ LANGUAGE sql;` }]),
  );
});

test("시험 문장 하나의 시간은 기본 10초로 묶고, 사람이 낼 긴 문장은 단위를 붙여 늘린다", () => {
  assert.match(rehearsalScript([INDEX], { statementTimeout: "5min" }), /^set local statement_timeout = '5min';$/mu);
  assert.throws(() => rehearsalScript([INDEX], { statementTimeout: "300" }), /단위를 붙인 수/u);
});

test("같은 마이그레이션이 두 번 나오거나 도중에 트랜잭션이 끝나거나 BEGIN 없이 시작한 출력은 기록으로 쓰지 않는다", () => {
  const twice = psqlOutput({ blocks: [[INDEX, ["1900"]], [INDEX, ["5"]]] });
  assert.match(parseRehearsalOutput(twice).problems.join("\n"), /표식이 두 번 나옵니다/u);

  const committed = psqlOutput().replace("CREATE INDEX", "CREATE INDEX\nCOMMIT\nWARNING:  there is no transaction in progress");
  assert.match(parseRehearsalOutput(committed).problems.join("\n"), /no transaction in progress/u);

  assert.match(parseRehearsalOutput(psqlOutput().replace("BEGIN\n", "")).problems.join("\n"), /BEGIN으로 시작하지 않았습니다/u);
});

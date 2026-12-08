import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { MACHINE_TOKEN_PATTERN, issueSql, machineTokenSha256, newMachineToken, revokeSql, setupSql } from "./machine-credential.mjs";

test("발급 토큰은 서버가 받는 꼴이고, 서버와 같은 꼴 정의를 쓴다", async () => {
  for (let index = 0; index < 20; index += 1) assert.match(newMachineToken(), MACHINE_TOKEN_PATTERN);
  const server = await readFile(new URL("../../apps/server/src/platform/auth/machine-credential.ts", import.meta.url), "utf8");
  assert.ok(server.includes(`export const MACHINE_TOKEN_PATTERN = ${MACHINE_TOKEN_PATTERN.toString()};`));
});

test("발급 SQL은 토큰 원문이 아니라 sha256만 넣고 만료를 DB 시각으로 정한다", () => {
  const token = `ebm_${"Z".repeat(43)}`;
  const sql = issueSql({ principalId: "12", label: "배포 확인 — 2026-12-09 kano", token });
  assert.ok(sql.includes(`'${machineTokenSha256(token)}'`));
  assert.ok(!sql.includes(token));
  assert.match(sql, /now\(\) \+ interval '90 days'/u);
});

test("잘못된 principal·라벨·기간·토큰은 SQL을 만들지 않는다", () => {
  const token = `ebm_${"Z".repeat(43)}`;
  assert.throws(() => issueSql({ principalId: "0", label: "x", token }), /양의 정수/u);
  assert.throws(() => issueSql({ principalId: "1; drop table app.principal", label: "x", token }), /양의 정수/u);
  assert.throws(() => issueSql({ principalId: "1", label: " ", token }), /라벨/u);
  assert.throws(() => issueSql({ principalId: "1", label: "x", days: 401, token }), /1~400일/u);
  assert.throws(() => issueSql({ principalId: "1", label: "x", token: "ebm_short" }), /꼴/u);
});

test("라벨의 따옴표는 SQL 문장을 깨지 않는다", () => {
  const sql = issueSql({ principalId: "1", label: "kano's probe", token: `ebm_${"Z".repeat(43)}` });
  assert.ok(sql.includes("'kano''s probe'"));
});

test("준비 SQL은 한 거래로 principal·workspace·소유·기본 workspace·사업장 하나를 만들고 자리는 주지 않는다", () => {
  const sql = setupSql({ businessNumber: "9000000016" });
  assert.match(sql, /^begin;/u);
  assert.match(sql, /commit;\n$/u);
  for (const table of ["app.principal", "app.workspace ", "app.workspace_membership", "app.principal_default_workspace", "app.registered_business"]) {
    assert.ok(sql.includes(`insert into ${table}`), table);
  }
  assert.ok(!sql.includes("market_seat"));
  assert.throws(() => setupSql({ businessNumber: "123" }), /10자리/u);
});

test("회수는 행을 지우지 않고 시각을 채운다", () => {
  const sql = revokeSql({ machineCredentialId: "3" });
  assert.match(sql, /^update app\.machine_credential set revoked_at = now\(\)/u);
  assert.ok(!/delete/iu.test(sql));
});

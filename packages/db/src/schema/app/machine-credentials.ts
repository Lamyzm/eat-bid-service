/**
 * @module 책임: 사람 로그인 없이 읽기만 하는 기계 principal의 토큰 발급·만료·회수 이력을 사용자 작성 상태로 소유한다(#358).
 *
 * 토큰 원문은 저장하지 않고 sha256만 둔다. DB 덤프나 읽기 권한이 곧 토큰이 되지 않게 하려는 것이다. 토큰은
 * 32바이트 난수라 소금 없는 해시로도 거꾸로 찾을 수 없다. 회전은 새 행을 발급하고 옛 행의 `revoked_at`을
 * 채운다 — 행을 지우면 언제 누가 어느 토큰으로 읽었는지의 흔적이 사라진다.
 *
 * 권한 범위는 열로 두지 않는다. 기계 토큰은 언제나 읽기 전용이고, 어느 operation을 읽을지는 서버 코드의
 * 표시(`@MachineReadable()`)가 정한다. 범위 열을 두면 DB 한 줄을 바꿔 쓰기 권한이 생길 길이 열린다.
 */
import { sql } from "drizzle-orm";
import { bigint, char, check, index, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";

export const machineCredential = appSchema.table(
  "machine_credential",
  {
    machineCredentialId: bigint("machine_credential_id", { mode: "bigint" }).generatedAlwaysAsIdentity().primaryKey(),
    principalId: bigint("principal_id", { mode: "bigint" })
      .notNull()
      .references(() => principal.principalId),
    tokenSha256: char("token_sha256", { length: 64 }).notNull(),
    label: text("label").notNull(),
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("machine_credential_token_sha256_key").on(table.tokenSha256),
    index("machine_credential_principal_idx").on(table.principalId),
    check("machine_credential_token_sha256_hex", sql`${table.tokenSha256} ~ '^[0-9a-f]{64}$'`),
    check("machine_credential_label_present", sql`length(btrim(${table.label})) > 0`),
    // 만료 없는 토큰은 잊힌 채 영원히 산다. 발급 절차가 90일을 기본으로 하고, 이 제약은 그 상한을 DB가 지킨다.
    check(
      "machine_credential_expiry_bounded",
      sql`${table.expiresAt} > ${table.issuedAt} and ${table.expiresAt} <= ${table.issuedAt} + interval '400 days'`,
    ),
    check("machine_credential_revoked_after_issued", sql`${table.revokedAt} is null or ${table.revokedAt} >= ${table.issuedAt}`),
  ],
);

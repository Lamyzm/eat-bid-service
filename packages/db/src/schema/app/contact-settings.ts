/**
 * @module 책임: 고객 화면에 보일 운영자 연락처·입금 계좌 한 줄과 계정(워크스페이스)마다 남긴 고객 전화번호·이름을 사용자 작성 상태로 소유한다
 * (ADR 0089 결정 7, ADR 0144, #401·#1090).
 *
 * 둘을 한 파일에 두는 이유는 같은 이유로 바뀌기 때문이다. 운영자와 고객이 서로 연락하는 길의 모양이 바뀌면 두 표가 함께 바뀐다.
 * 번호와 계좌는 코드·환경 변수·시드에 넣지 않는다 — 운영자가 화면에서 넣는 값이라, 코드에 두면 바꿀 때마다 배포가 필요하고
 * 저장소에 진짜 계좌가 남는다.
 */
import { sql } from "drizzle-orm";
import { bigint, boolean, check, foreignKey, text, timestamp } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";
import { workspace } from "./workspaces.js";

/**
 * 운영 설정은 서비스 전체에 한 줄이다. 키 열 `singleton`이 언제나 true라 두 번째 줄이 생기지 못한다 — 줄이 둘이면 고객마다 다른
 * 계좌를 보게 된다. 줄이 아직 없으면 "넣지 않음"이고, 고객 쪽은 연락처·계좌 줄을 그리지 않는다.
 *
 * 계좌는 세 칸이 함께 있거나 함께 비어 있다. 은행만 있는 계좌는 입금할 수 없는 반쪽 안내다.
 */
export const operatorContactSetting = appSchema.table(
  "operator_contact_setting",
  {
    singleton: boolean("singleton").primaryKey().default(true),
    phoneNumber: text("phone_number"),
    bankName: text("bank_name"),
    bankAccountNumber: text("bank_account_number"),
    bankAccountHolder: text("bank_account_holder"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    updatedByPrincipalId: bigint("updated_by_principal_id", { mode: "bigint" }).notNull(),
  },
  (table) => [
    foreignKey({
      name: "operator_contact_setting_updated_by_principal_fkey",
      columns: [table.updatedByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    check("operator_contact_setting_singleton", sql`${table.singleton}`),
    check(
      "operator_contact_setting_bank_complete",
      sql`(${table.bankName} is null) = (${table.bankAccountNumber} is null)
        and (${table.bankName} is null) = (${table.bankAccountHolder} is null)`,
    ),
    check(
      "operator_contact_setting_values_present",
      sql`(${table.phoneNumber} is null or length(btrim(${table.phoneNumber})) > 0)
        and (${table.bankName} is null or length(btrim(${table.bankName})) > 0)
        and (${table.bankAccountNumber} is null or length(btrim(${table.bankAccountNumber})) > 0)
        and (${table.bankAccountHolder} is null or length(btrim(${table.bankAccountHolder})) > 0)`,
    ),
  ],
);

/**
 * 고객 전화번호와 그 번호로 찾을 사람의 이름이다. 계정(워크스페이스)마다 하나이고 가입할 때 함께 받는다(ADR 0144). 행이
 * 없으면 넣지 않은 것이고, 번호를 지우면 행을 지운다 — 지운 번호와 이름을 남길 업무 이유가 없고 남기면 개인정보만 늘어난다.
 *
 * 이름을 `principal`이나 `workspace`에 두지 않는 이유는 쓰임이 번호와 같기 때문이다. 운영자가 이 번호로 전화해 찾을 사람이라 함께 읽고 함께
 * 지운다. `workspace.operator_name`은 운영자가 붙이는 고객 이름이고 `auth_user.name`은 Google 별명일 수 있어 둘 다 이 이름이 아니다.
 */
export const workspaceContactPhone = appSchema.table(
  "workspace_contact_phone",
  {
    workspaceId: bigint("workspace_id", { mode: "bigint" }).primaryKey(),
    phoneNumber: text("phone_number").notNull(),
    // 이름을 받기 전에 만든 계정은 null이다. Google 이름으로 채우지 않는다.
    contactName: text("contact_name"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    updatedByPrincipalId: bigint("updated_by_principal_id", { mode: "bigint" }).notNull(),
  },
  (table) => [
    // 키 열이 곧 FK 열이라 자동 이름이 해시로 나온다. 뒤 마이그레이션이 제약을 지울 때 이름을 맞히도록 고정한다.
    foreignKey({
      name: "workspace_contact_phone_workspace_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspace.workspaceId],
    }),
    foreignKey({
      name: "workspace_contact_phone_updated_by_principal_fkey",
      columns: [table.updatedByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    check("workspace_contact_phone_present", sql`length(btrim(${table.phoneNumber})) > 0`),
    check("workspace_contact_phone_name_present", sql`${table.contactName} is null or length(btrim(${table.contactName})) > 0`),
  ],
);

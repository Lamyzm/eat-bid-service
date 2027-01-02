import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, primaryKey, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";
import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";

/**
 * 고객이 아닌 두 종류는 사람이 쓰지 않고, 고객을 세거나 고르는 조회에서 빠진다.
 * - `probe`: 배포마다 화면 속도를 재는 점검 계정이다. 이용권이 없어 값을 받지 않는다(ADR 0151).
 * - `trial`: 고객과 같은 화면과 값을 보며 점검하는 체험 계정이다. 이용권, 자리, 사업장을 고객처럼 갖고 번호는 저장하지 않는다(ADR 0159).
 */
export const workspaceKinds = ["customer", "probe", "trial"] as const;

export const workspace = appSchema.table("workspace", {
  workspaceId: bigint("workspace_id", { mode: "bigint" }).generatedAlwaysAsIdentity().primaryKey(),
  name: text("name").notNull(),
  // 가입이 만드는 계정은 모두 고객이다. 점검 계정과 체험 계정은 운영 절차가 SQL로 만들고, 만든 뒤 종류를 바꾸지 않는다.
  kind: varchar("kind", { length: 16, enum: workspaceKinds }).notNull().default("customer"),
  // 운영자가 붙인 고객 이름이다(admin-area §3.1). 비어 있으면 대표 사업장 eaT 상호를 읽을 때 만든다. `name`의 기본값
  // `내 워크스페이스`를 표지로 쓰지 않으려고 열을 따로 둔다 — 문자열을 상태 표지로 쓰지 않는다(AGENTS 2).
  operatorName: text("operator_name"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  // 운영자가 `새 고객에서 빼기`를 누른 때와 그 사람이다(ADR 0094 결정 1, admin-area §5). 새 고객 판정의 원천은 이 열이다 —
  // 같은 거래에서 남기는 `app.operator_event` `customer_dismissed`는 텔레그램 감시가 읽는 사건이라 판정에 읽지 않는다.
  // 한 번 빼면 되돌리지 않는다. 이용권을 발급하면 판정이 저절로 새 고객에서 빠지므로 되돌릴 까닭이 없다.
  newCustomerDismissedAt: timestamp("new_customer_dismissed_at", { withTimezone: true }),
  newCustomerDismissedByPrincipalId: bigint("new_customer_dismissed_by_principal_id", { mode: "bigint" }),
}, (table) => [
  // 열 이름이 길어 자동 이름이 해시로 나온다. 뒤 마이그레이션이 이름을 맞힐 수 있게 고정한다.
  foreignKey({
    name: "workspace_new_customer_dismissed_by_fkey",
    columns: [table.newCustomerDismissedByPrincipalId],
    foreignColumns: [principal.principalId],
  }),
  // 시각과 처리자는 함께 있거나 함께 없다. 한쪽만 있으면 누가 뺐는지 모르는 빼기가 생긴다.
  check(
    "workspace_new_customer_dismissal_pair",
    sql`(${table.newCustomerDismissedAt} is null) = (${table.newCustomerDismissedByPrincipalId} is null)`,
  ),
  check("workspace_kind_known", sql`${table.kind} in ('customer', 'probe', 'trial')`),
  // 점검 계정과 체험 계정은 하나씩이다. 둘이면 서버가 어느 계정의 세션을 내줄지 정하지 못한다.
  uniqueIndex("workspace_single_probe_key").on(table.kind).where(sql`${table.kind} = 'probe'`),
  uniqueIndex("workspace_single_trial_key").on(table.kind).where(sql`${table.kind} = 'trial'`),
]);

// membership의 grain은 workspace와 principal의 한 쌍이며 role은 그 관계의 속성이다.
export const workspaceMembership = appSchema.table(
  "workspace_membership",
  {
    workspaceId: bigint("workspace_id", { mode: "bigint" })
      .notNull()
      .references(() => workspace.workspaceId),
    principalId: bigint("principal_id", { mode: "bigint" })
      .notNull()
      .references(() => principal.principalId),
    role: varchar("role", { length: 32 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.principalId] }),
    // 값의 권위는 contracts의 Zod enum이고 이 제약은 그 사본을 DB가 강제한다. 자유 문자열로 두면
    // 오타 하나가 권한 없는 역할이 아니라 조용히 통과하는 새 역할이 된다(ADR 0032 §3).
    check("workspace_membership_role_allowed", sql`${table.role} in ('owner', 'member')`),
  ],
);

/**
 * 첫 저장이 만든 개인 workspace를 principal마다 하나로 고정한다.
 *
 * 왜 membership에 전역 unique를 걸지 않는가: 그 제약은 "한 사람은 한 workspace의 owner"라는 도메인
 * 권한 제한이 되어 초대와 다중 소유를 미리 막는다. 여기서 필요한 것은 동시 초기화가 workspace를 둘
 * 만들지 않는다는 보장뿐이고, 그 보장은 이 관계의 PK 하나로 충분하다. 경쟁에서 진 트랜잭션은 통째로
 * 되돌아가므로 주인 없는 workspace도 남지 않는다(ADR 0032 §8).
 */
export const principalDefaultWorkspace = appSchema.table("principal_default_workspace", {
  principalId: bigint("principal_id", { mode: "bigint" })
    .primaryKey()
    .references(() => principal.principalId),
  workspaceId: bigint("workspace_id", { mode: "bigint" })
    .notNull()
    .references(() => workspace.workspaceId),
  initializedAt: timestamp("initialized_at", { withTimezone: true }).notNull().defaultNow(),
});

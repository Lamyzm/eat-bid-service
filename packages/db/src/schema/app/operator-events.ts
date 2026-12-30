/**
 * @module 책임: 운영자에게 알릴 사건(새 고객·이용권 바뀜·새 고객에서 빼기·칸 초과)을, 사건이 일어난 쓰기와 같은 거래 안에서 보낼 사실까지 다 담아 남기는
 * `app.operator_event`를 소유한다(ADR 0089 결정 10).
 *
 * 왜 사건 표인가: 서버는 텔레그램 토큰도 스케줄러도 갖지 않는다(AGENTS 9). 보내기는 15분 감시 CronWorkflow가 하고, 감시는 dataplane 역할로 돈다.
 * dataplane에 `app`의 사업장·이용권·계정 표를 열어 주면 사용자 작성 상태 전체에 닿는다. 그래서 서버가 쓰기 순간에 보낼 사실을 이 표 한 줄로
 * 굳히고, dataplane은 이 표 하나만 SELECT한다.
 *
 * 왜 사실을 그때 굳히는가: 감시가 15분 뒤에 계정 상태를 다시 읽으면 그 사이 바뀐 값(취소된 등록, 다른 계정의 같은 번호)이 섞여, 알림이 일어난 일과
 * 다른 이야기를 한다. 한 줄은 일어난 그 순간의 사실이다. 행은 고치지도 지우지도 않는다.
 *
 * 여기 담지 않는 것: 사용자가 넣은 글(주소·전화번호·고객 이름), Google 이름, 메일. 텔레그램으로 나가는 표라 처음부터 열을 두지 않는다.
 */
import { sql } from "drizzle-orm";
import { bigint, char, check, foreignKey, index, integer, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { workspace } from "./workspaces.js";

/**
 * - `customer_registered`: 계정이 처음으로 사업장을 등록했다(새 고객 알림).
 * - `account_pass_changed`: 운영자가 이용권을 발급·연장·취소·해지했다. 만료 7일 전 알림과 "새 고객을 처리했다"의 근거다.
 * - `customer_dismissed`: 운영자가 `새 고객에서 빼기`를 눌렀다. 아침 묶음에서 그 고객을 다시 들지 않는다.
 * - `business_slots_exceeded`: 고객이 사업장을 등록해 등록된 사업장이 운영자가 정한 칸 수보다 많아졌다. 등록은 막지 않았다(ADR 0146 결정 4).
 */
export const OPERATOR_EVENT_KINDS = [
  "customer_registered",
  "account_pass_changed",
  "customer_dismissed",
  "business_slots_exceeded",
] as const;
export type OperatorEventKind = (typeof OPERATOR_EVENT_KINDS)[number];

export const operatorEvent = appSchema.table(
  "operator_event",
  {
    operatorEventId: bigint("operator_event_id", { mode: "bigint" }).generatedAlwaysAsIdentity().primaryKey(),
    // 고객 번호다. 운영 화면의 `고객 12`와 링크 `/admin/customers/12`가 이 값이다.
    workspaceId: bigint("workspace_id", { mode: "bigint" }).notNull(),
    kind: varchar("kind", { length: 32 }).notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    // 등록한 사업자번호의 앞 3자리다. 열 자리를 다 싣지 않는다 — 알림은 "어느 번호인지 짐작"까지만 돕고, 대조는 운영 화면에서 한다.
    businessNumberPrefix: char("business_number_prefix", { length: 3 }),
    // 그 순간 eaT가 이 계정의 사업장에 붙인 상호다. 원본이 아직 그 번호를 관측하지 못했으면 비어 있다(모름은 유효한 상태다).
    eatFirmName: text("eat_firm_name"),
    // 그 순간 같은 사업자번호를 살아 있는 등록으로 가진 다른 계정의 번호다. 새 고객 사건에서 빈 배열은 없다는 뜻이다(모름이 아니다).
    // 다른 종류의 사건은 이 사실을 담지 않아 기본값인 빈 배열이고, 같은 번호가 없다는 뜻이 아니다.
    sameNumberWorkspaceIds: bigint("same_number_workspace_ids", { mode: "bigint" })
      .array()
      .notNull()
      .default(sql`'{}'::bigint[]`),
    // 이용권을 쓴 뒤 이 계정의 살아 있는(취소되지 않은) 기간 가운데 가장 늦은 끝이다. 비어 있으면 살아 있는 기간이 없다. 만료일은 끝 − 1일(KST)이다.
    accountPassEndsAt: timestamp("account_pass_ends_at", { withTimezone: true }),
    // 칸 초과 사건의 두 수다. 그 등록을 마친 순간의 등록된 사업장 수와 그때의 칸 수다. 감시가 나중에 다시 세면 그사이 바뀐 수가 섞인다.
    activeBusinessCount: integer("active_business_count"),
    businessSlots: integer("business_slots"),
  },
  (table) => [
    foreignKey({
      name: "operator_event_workspace_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspace.workspaceId],
    }),
    // 감시는 "지난 회차 뒤에 생긴 사건"과 "계정마다 가장 최근 이용권 사건"을 읽는다.
    index("operator_event_kind_occurred_idx").on(table.kind, table.occurredAt),
    index("operator_event_workspace_occurred_idx").on(table.workspaceId, table.occurredAt),
    // 새 고객은 계정마다 한 번이다. 사업장을 지우고 다시 넣어도 두 번째 새 고객 알림은 없다.
    uniqueIndex("operator_event_customer_registered_key")
      .on(table.workspaceId)
      .where(sql`${table.kind} = 'customer_registered'`),
    check(
      "operator_event_kind_known",
      sql`${table.kind} in ('customer_registered', 'account_pass_changed', 'customer_dismissed', 'business_slots_exceeded')`,
    ),
    check(
      "operator_event_business_number_prefix_digits",
      sql`${table.businessNumberPrefix} is null or ${table.businessNumberPrefix} ~ '^[0-9]{3}$'`,
    ),
    // 새 고객 줄은 번호 앞자리를 반드시 담는다. 알림이 "어느 번호인가"를 말하지 못하면 운영자가 링크를 열기 전에 판단할 재료가 없다.
    check(
      "operator_event_customer_registered_has_prefix",
      sql`${table.kind} <> 'customer_registered' or ${table.businessNumberPrefix} is not null`,
    ),
    // 이용권 끝은 이용권 사건만 담는다. 다른 사건에 끝이 실리면 만료 알림이 그 줄을 이용권 사실로 잘못 읽는다.
    check(
      "operator_event_pass_end_only_on_pass",
      sql`${table.kind} = 'account_pass_changed' or ${table.accountPassEndsAt} is null`,
    ),
    // 칸 초과 사건은 두 수를 반드시 담고 정말 넘었을 때만 남는다. 다른 사건에는 두 수가 없다.
    check(
      "operator_event_slot_counts_only_on_exceeded",
      sql`case when ${table.kind} = 'business_slots_exceeded'
        then ${table.activeBusinessCount} is not null and ${table.businessSlots} is not null and ${table.activeBusinessCount} > ${table.businessSlots}
        else ${table.activeBusinessCount} is null and ${table.businessSlots} is null end`,
    ),
    // 칸 초과 알림은 고객 번호와 두 수만 말한다. 상호, 번호 앞자리, 같은 번호의 고객을 담지 않아야 보내는 쪽이 실수로 싣지 못한다.
    check(
      "operator_event_slots_exceeded_has_no_business",
      sql`${table.kind} <> 'business_slots_exceeded' or (${table.businessNumberPrefix} is null and ${table.eatFirmName} is null
        and cardinality(${table.sameNumberWorkspaceIds}) = 0)`,
    ),
  ],
);

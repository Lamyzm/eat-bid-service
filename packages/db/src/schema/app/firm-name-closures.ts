/**
 * @module 책임: 정정 요청으로 업체 이름을 고객 응답에서 내리고 되돌린 운영자 기록을 덧붙이기만 하는 줄로 소유한다(ADR 0099 결정 7, #681).
 *
 * core·mart의 사실은 지우지 않는다(AGENTS 1·3). 고객에게 이름을 내보낼지는 이 표에서 업체마다 가장 나중 줄이 `closed`인지로
 * 파생한다 — 되돌리기도 새 줄이라 언제 누가 왜 닫고 열었는지가 남는다(ADR 0094 운영자 기록 규칙). 본인 확인에 쓴 사업자등록증
 * 사본은 대표자 개인정보가 있어 보관하지 않고 확인 방법만 남긴다(firm-lookup.md §5.5).
 */
import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, index, text, timestamp, varchar } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";

export const firmNameClosureKinds = ["closed", "reopened"] as const;

// 지금 받는 본인 확인은 하나다. 요청자가 낸 사업자등록증의 번호가 그 업체의 eaT 사업자번호 코드와 같은지 운영자가 본다.
export const firmNameClosureVerifications = ["business_registration_number"] as const;

export const firmNameClosure = appSchema.table(
  "firm_name_closure",
  {
    firmNameClosureId: bigint("firm_name_closure_id", { mode: "bigint" }).generatedAlwaysAsIdentity().primaryKey(),
    // `core.supplier_party`의 번호지만 FK를 걸지 않는다. FK 마이그레이션이 수집이 쓰는 core 표에 잠금을 잡고, 업체 존재는 닫을 때
    // 서버가 확인한다(operator_recent_firm과 같은 판단).
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    kind: varchar("kind", { length: 16 }).notNull(),
    verification: varchar("verification", { length: 32 }),
    reason: text("reason").notNull(),
    actorPrincipalId: bigint("actor_principal_id", { mode: "bigint" }).notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    foreignKey({
      name: "firm_name_closure_actor_fkey",
      columns: [table.actorPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    // 응답마다 "이 업체들 가운데 지금 닫힌 것"을 업체별 가장 나중 줄로 묻는다. 나중은 쓴 순서(id)다 — 서버가 찍은 시각은 잠금을
    // 잡기 전이라 동시 처리 둘의 시각 순서가 쓴 순서와 어긋날 수 있다.
    index("firm_name_closure_party_latest_idx").on(table.supplierPartyId, table.firmNameClosureId.desc()),
    check("firm_name_closure_kind_known", sql`${table.kind} in ('closed', 'reopened')`),
    // 닫을 때만 본인 확인을 거친다. 되돌리기는 운영자 정정이라 확인 방법이 없다.
    check(
      "firm_name_closure_verification_matches_kind",
      sql`case
        when ${table.kind} = 'closed' then ${table.verification} in ('business_registration_number')
        else ${table.verification} is null
      end`,
    ),
    check("firm_name_closure_reason_present", sql`length(btrim(${table.reason})) between 1 and 500`),
  ],
);

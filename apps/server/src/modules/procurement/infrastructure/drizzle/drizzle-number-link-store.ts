/**
 * @module 책임: 연결 계정 port를 `app.business_number_link`의 결정 쌓기·취소 UPDATE와, 번호·계정 이름·업체 관측 이름 조회로 구현한다(ADR 0089 결정 3).
 *
 * 줄을 지우지 않는다. 지금 결정은 번호마다 취소되지 않은 가장 나중 줄이고, 같은 번호의 쓰기는 transaction 범위 advisory lock으로
 * 줄 세운다 — 결정이 쌓이는 표라 unique로 막을 수 없다.
 */
import { sql, type SQL } from "drizzle-orm";
import type { Temporal } from "@eatbid/domain";

import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import { supplierPartyOf } from "../../../../platform/database/supplier-party-of-number";
import { transactionDatabase, type TransactionHandle } from "../../../../platform/database/unit-of-work";
import { instantOf, UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";
import type {
  FirmDescription,
  NumberLinkCause,
  NumberLinkDecisionRecord,
  NumberLinkStore,
} from "../../application/number-link-store";
import { currentNumberLinkQuery } from "../../shared/value-split/infrastructure/drizzle/drizzle-number-group-reader";
import type { AuctionReadDatabase } from "./drizzle-auction-reader";
import { observedBusinessNumber } from "./drizzle-operator-firm-reader";
import { latestSupplierLabelLateral } from "./operator-firm-queries";
import { bigintValue, observedLabel } from "./postgres-row-values";

type DecisionRow = Readonly<{
  business_number_link_id: string;
  business_number: string;
  workspace_id: string;
  decided_at: string;
  decided_by_principal_id: string;
  cause: NumberLinkCause;
  cancelled_at: string | null;
}>;

function rows<Row>(result: unknown): readonly Row[] {
  return Array.isArray(result) ? result as Row[] : [];
}

function execute(transaction: TransactionHandle, query: SQL): Promise<unknown> {
  return (transactionDatabase(transaction) as AuctionReadDatabase).execute(query);
}

const DECISION_COLUMNS = sql`
  link.business_number_link_id::text as business_number_link_id,
  link.business_number,
  link.workspace_id::text as workspace_id,
  to_char(link.decided_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as decided_at,
  link.decided_by_principal_id::text as decided_by_principal_id,
  link.cause,
  case when link.cancelled_at is null then null
       else to_char(link.cancelled_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) end as cancelled_at`;

function decisionOf(row: DecisionRow): NumberLinkDecisionRecord {
  return {
    businessNumberLinkId: bigintValue(row.business_number_link_id),
    businessNumber: row.business_number,
    workspaceId: bigintValue(row.workspace_id),
    decidedAt: instantOf(row.decided_at),
    decidedByPrincipalId: bigintValue(row.decided_by_principal_id),
    cause: row.cause,
    cancelledAt: row.cancelled_at === null ? null : instantOf(row.cancelled_at),
  };
}

export class DrizzleNumberLinkStore implements NumberLinkStore {
  async lockNumber(transaction: TransactionHandle, businessNumber: string): Promise<void> {
    // 이름 공간 문자열을 섞어 다른 advisory lock과 키가 겹치지 않게 한다.
    await execute(transaction, sql`select pg_advisory_xact_lock(hashtextextended(${`business_number_link:${businessNumber}`}, 0))`);
  }

  async findRegisteredNumber(transaction: TransactionHandle, registeredBusinessId: bigint): Promise<string | null> {
    const [row] = rows<{ business_number: string }>(await execute(transaction, sql`
      select registration.business_number
        from app.registered_business registration
       where registration.registered_business_id = ${registeredBusinessId}::bigint and registration.revoked_at is null`));
    return row?.business_number ?? null;
  }

  async workspaceNames(transaction: TransactionHandle, workspaceIds: readonly bigint[]): Promise<ReadonlyMap<bigint, string>> {
    const result = await execute(transaction, sql`
      select workspace.workspace_id::text as workspace_id, workspace.name
        from app.workspace workspace
       where workspace.workspace_id = any(${bigintArrayLiteral(workspaceIds)}::bigint[])`);
    return new Map(rows<{ workspace_id: string; name: string }>(result).map((row) => [bigintValue(row.workspace_id), row.name]));
  }

  async findFirm(transaction: TransactionHandle, businessNumber: string): Promise<FirmDescription | null> {
    // 번호 하나가 업체 둘을 가리키면 고르지 않는다. 등록 사업장의 업체 대조와 같은 규칙이다(ADR 0033 §1).
    const [row] = rows<{ supplier_party_id: string; supplier_label: string | null; business_number_code: string | null }>(
      await execute(transaction, sql`
        select party.supplier_party_id::text as supplier_party_id,
               label.supplier_label,
               number.code as business_number_code
          from ${supplierPartyOf(sql`${businessNumber}::char(10)`)} matched
          join core.supplier_party party on party.supplier_party_id = matched.supplier_party_id
          left join core.code_value number on number.code_value_id = party.business_number_code_value_id
          left join ${latestSupplierLabelLateral(sql`party.supplier_party_id`, null)} label on true
         where matched.supplier_party_count = 1`));
    return row === undefined ? null : {
      supplierPartyId: bigintValue(row.supplier_party_id),
      supplierLabel: observedLabel(row.supplier_label),
      businessNumber: observedBusinessNumber(row.business_number_code),
    };
  }

  async findLatestDecision(transaction: TransactionHandle, businessNumber: string): Promise<NumberLinkDecisionRecord | null> {
    return this.oneDecision(transaction, sql`
        from app.business_number_link link
       where link.business_number = ${businessNumber}
       order by link.business_number_link_id desc
       limit 1`);
  }

  async findCurrentDecision(transaction: TransactionHandle, businessNumber: string): Promise<NumberLinkDecisionRecord | null> {
    return this.oneDecision(transaction, sql`from (${currentNumberLinkQuery(sql`${businessNumber}`)}) link`);
  }

  async findDecision(transaction: TransactionHandle, businessNumberLinkId: bigint): Promise<NumberLinkDecisionRecord | null> {
    return this.oneDecision(transaction, sql`
        from app.business_number_link link
       where link.business_number_link_id = ${businessNumberLinkId}::bigint`);
  }

  async insertDecision(transaction: TransactionHandle, input: {
    readonly businessNumber: string;
    readonly workspaceId: bigint;
    readonly cause: NumberLinkCause;
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<NumberLinkDecisionRecord> {
    const [row] = rows<DecisionRow>(await execute(transaction, sql`
      insert into app.business_number_link as link (business_number, workspace_id, decided_at, decided_by_principal_id, cause)
      values (${input.businessNumber}, ${input.workspaceId}::bigint, ${input.at.toString()}::timestamptz,
              ${input.actorPrincipalId}::bigint, ${input.cause})
      returning ${DECISION_COLUMNS}`));
    if (row === undefined) throw new Error("연결 계정 결정 INSERT가 줄을 돌려주지 않았다");
    return decisionOf(row);
  }

  async cancelDecision(transaction: TransactionHandle, input: {
    readonly businessNumberLinkId: bigint;
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<void> {
    await execute(transaction, sql`
      update app.business_number_link
         set cancelled_at = greatest(${input.at.toString()}::timestamptz, decided_at),
             cancelled_by_principal_id = ${input.actorPrincipalId}::bigint
       where business_number_link_id = ${input.businessNumberLinkId}::bigint and cancelled_at is null`);
  }

  /** `from`은 결정 줄 하나를 `link`라는 이름으로 내는 절이다. */
  private async oneDecision(transaction: TransactionHandle, from: SQL): Promise<NumberLinkDecisionRecord | null> {
    const [row] = rows<DecisionRow>(await execute(transaction, sql`select ${DECISION_COLUMNS} ${from}`));
    return row === undefined ? null : decisionOf(row);
  }
}

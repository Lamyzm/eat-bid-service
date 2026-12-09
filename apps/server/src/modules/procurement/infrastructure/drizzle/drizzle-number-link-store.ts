/**
 * @module 책임: 연결 계정 port를 `app.registered_business`의 활성 등록 조회와 `app.business_number_link`의 결정 쌓기·취소 UPDATE로 구현하고, 업체 관측 이름을 붙인다(ADR 0089 결정 3).
 *
 * 줄을 지우지 않는다. 지금 결정은 번호마다 취소되지 않은 가장 나중 줄이고, 같은 번호의 쓰기는 transaction 범위 advisory lock으로
 * 줄 세운다 — 결정이 쌓이는 표라 unique로 막을 수 없다.
 */
import { sql, type SQL } from "drizzle-orm";
import type { Temporal } from "@eatbid/domain";

import { transactionDatabase, type TransactionHandle } from "../../../../platform/database/unit-of-work";
import { instantOf, UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";
import type {
  FirmDescriber,
  FirmDescription,
  NumberLinkCause,
  NumberLinkDecisionRecord,
  NumberLinkStore,
  NumberRegistrationRecord,
  NumberStandingRecord,
} from "../../application/number-link-store";
import type { AuctionReadDatabase } from "./drizzle-auction-reader";
import { observedBusinessNumber } from "./drizzle-operator-firm-reader";
import { latestSupplierLabelLateral } from "./operator-firm-queries";
import { bigintValue, observedLabel } from "./postgres-row-values";

type RegistrationRow = Readonly<{
  registered_business_id: string;
  workspace_id: string;
  business_number: string;
  workspace_name: string;
  registered_at: string;
}>;

type DecisionRow = Readonly<{
  business_number_link_id: string;
  business_number: string;
  workspace_id: string;
  decided_at: string;
  decided_by_principal_id: string;
  cause: NumberLinkCause;
  cancelled_at: string | null;
}>;

type StandingRow = Readonly<{
  registered_business_id: string;
  business_number: string;
  decided_workspace_id: string | null;
  registrations: readonly { workspace_id: string; registered_business_id: string }[];
}>;

function rows<Row>(result: unknown): readonly Row[] {
  return Array.isArray(result) ? result as Row[] : [];
}

function execute(transaction: TransactionHandle, query: SQL): Promise<unknown> {
  return (transactionDatabase(transaction) as AuctionReadDatabase).execute(query);
}

const REGISTRATION_COLUMNS = sql`
  registration.registered_business_id::text as registered_business_id,
  registration.workspace_id::text as workspace_id,
  registration.business_number,
  workspace.name as workspace_name,
  to_char(registration.registered_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as registered_at`;

const DECISION_COLUMNS = sql`
  link.business_number_link_id::text as business_number_link_id,
  link.business_number,
  link.workspace_id::text as workspace_id,
  to_char(link.decided_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as decided_at,
  link.decided_by_principal_id::text as decided_by_principal_id,
  link.cause,
  case when link.cancelled_at is null then null
       else to_char(link.cancelled_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) end as cancelled_at`;

function registrationOf(row: RegistrationRow): NumberRegistrationRecord {
  return {
    registeredBusinessId: bigintValue(row.registered_business_id),
    workspaceId: bigintValue(row.workspace_id),
    businessNumber: row.business_number,
    workspaceName: row.workspace_name,
    registeredAt: instantOf(row.registered_at),
  };
}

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

/** 번호의 지금 결정(취소되지 않은 가장 나중 줄)을 고르는 조건이다. 목록 조회와 단건 조회가 같은 규칙을 쓴다. */
function currentDecisionOf(number: SQL): SQL {
  return sql`(
    select current_link.workspace_id
      from app.business_number_link current_link
     where current_link.business_number = ${number} and current_link.cancelled_at is null
     order by current_link.business_number_link_id desc
     limit 1)`;
}

export class DrizzleNumberLinkStore implements NumberLinkStore, FirmDescriber {
  async lockNumber(transaction: TransactionHandle, businessNumber: string): Promise<void> {
    // 이름 공간 문자열을 섞어 다른 advisory lock과 키가 겹치지 않게 한다.
    await execute(transaction, sql`select pg_advisory_xact_lock(hashtextextended(${`business_number_link:${businessNumber}`}, 0))`);
  }

  async findRegistration(transaction: TransactionHandle, registeredBusinessId: bigint): Promise<NumberRegistrationRecord | null> {
    const [row] = rows<RegistrationRow>(await execute(transaction, sql`
      select ${REGISTRATION_COLUMNS}
        from app.registered_business registration
        join app.workspace workspace on workspace.workspace_id = registration.workspace_id
       where registration.registered_business_id = ${registeredBusinessId}::bigint and registration.revoked_at is null`));
    return row === undefined ? null : registrationOf(row);
  }

  async listRegistrations(transaction: TransactionHandle, businessNumber: string): Promise<readonly NumberRegistrationRecord[]> {
    return rows<RegistrationRow>(await execute(transaction, sql`
      select ${REGISTRATION_COLUMNS}
        from app.registered_business registration
        join app.workspace workspace on workspace.workspace_id = registration.workspace_id
       where registration.business_number = ${businessNumber} and registration.revoked_at is null
       order by registration.registered_at, registration.registered_business_id`)).map(registrationOf);
  }

  async listStandings(transaction: TransactionHandle, workspaceId: bigint): Promise<readonly NumberStandingRecord[]> {
    const result = await execute(transaction, sql`
      select mine.registered_business_id::text as registered_business_id,
             mine.business_number,
             ${currentDecisionOf(sql`mine.business_number`)}::text as decided_workspace_id,
             (select json_agg(json_build_object(
                       'workspace_id', other.workspace_id::text,
                       'registered_business_id', other.registered_business_id::text)
                     order by other.registered_at, other.registered_business_id)
                from app.registered_business other
               where other.business_number = mine.business_number and other.revoked_at is null) as registrations
        from app.registered_business mine
       where mine.workspace_id = ${workspaceId}::bigint and mine.revoked_at is null
       order by mine.registered_at, mine.registered_business_id`);
    return rows<StandingRow>(result).map((row) => ({
      registeredBusinessId: bigintValue(row.registered_business_id),
      businessNumber: row.business_number,
      decidedWorkspaceId: row.decided_workspace_id === null ? null : bigintValue(row.decided_workspace_id),
      registrations: row.registrations.map((entry) => ({
        workspaceId: bigintValue(entry.workspace_id),
        registeredBusinessId: bigintValue(entry.registered_business_id),
      })),
    }));
  }

  async findLatestDecision(transaction: TransactionHandle, businessNumber: string): Promise<NumberLinkDecisionRecord | null> {
    return this.oneDecision(transaction, sql`link.business_number = ${businessNumber}`);
  }

  async findCurrentDecision(transaction: TransactionHandle, businessNumber: string): Promise<NumberLinkDecisionRecord | null> {
    return this.oneDecision(transaction, sql`link.business_number = ${businessNumber} and link.cancelled_at is null`);
  }

  async findDecision(transaction: TransactionHandle, businessNumberLinkId: bigint): Promise<NumberLinkDecisionRecord | null> {
    return this.oneDecision(transaction, sql`link.business_number_link_id = ${businessNumberLinkId}::bigint`);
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

  async describe(transaction: TransactionHandle, supplierPartyIds: readonly bigint[]): Promise<ReadonlyMap<bigint, FirmDescription>> {
    if (supplierPartyIds.length === 0) return new Map();
    const ids = sql.join(supplierPartyIds.map((id) => sql`${id}::bigint`), sql`, `);
    const result = await execute(transaction, sql`
      select party.supplier_party_id::text as supplier_party_id,
             label.supplier_label,
             number.code as business_number_code
        from core.supplier_party party
        left join core.code_value number on number.code_value_id = party.business_number_code_value_id
        left join ${latestSupplierLabelLateral(sql`party.supplier_party_id`, null)} label on true
       where party.supplier_party_id in (${ids})`);
    const described = new Map<bigint, FirmDescription>();
    for (const row of rows<{ supplier_party_id: string; supplier_label: string | null; business_number_code: string | null }>(result)) {
      const supplierPartyId = bigintValue(row.supplier_party_id);
      described.set(supplierPartyId, {
        supplierPartyId,
        supplierLabel: observedLabel(row.supplier_label),
        businessNumber: observedBusinessNumber(row.business_number_code),
      });
    }
    return described;
  }

  private async oneDecision(transaction: TransactionHandle, where: SQL): Promise<NumberLinkDecisionRecord | null> {
    const [row] = rows<DecisionRow>(await execute(transaction, sql`
      select ${DECISION_COLUMNS}
        from app.business_number_link link
       where ${where}
       order by link.business_number_link_id desc
       limit 1`));
    return row === undefined ? null : decisionOf(row);
  }
}

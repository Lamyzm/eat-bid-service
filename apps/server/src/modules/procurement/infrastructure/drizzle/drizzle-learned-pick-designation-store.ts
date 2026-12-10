/**
 * @module 책임: 학습 지정 port를 `app.learned_pick_designation`의 지금 줄 조회, 닫기 UPDATE와 새 줄 INSERT로 구현한다(ADR 0089 결정 4).
 *
 * 줄을 지우지 않는다. 바꾸기는 지금 줄을 닫고 새 줄을 쓰는 두 문장이고, 계정마다 지금 줄 하나는 표의 부분 unique가 지킨다.
 */
import { sql, type SQL } from "drizzle-orm";
import type { Temporal } from "@eatbid/domain";

import { transactionDatabase, type TransactionHandle } from "../../../../platform/database/unit-of-work";
import { instantOf, UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";
import type {
  LearnedPickDesignationCause,
  LearnedPickDesignationRecord,
  LearnedPickDesignationStore,
} from "../../application/learned-pick-designation-store";
import type { AuctionReadDatabase } from "./drizzle-auction-reader";
import { bigintValue } from "./postgres-row-values";

type DesignationRow = Readonly<{
  learned_pick_designation_id: string;
  workspace_id: string;
  supplier_party_id: string;
  designated_at: string;
  designated_by_principal_id: string;
  cause: LearnedPickDesignationCause;
}>;

function rows<Row>(result: unknown): readonly Row[] {
  return Array.isArray(result) ? result as Row[] : [];
}

function execute(transaction: TransactionHandle, query: SQL): Promise<unknown> {
  return (transactionDatabase(transaction) as AuctionReadDatabase).execute(query);
}

const COLUMNS = sql`
  designation.learned_pick_designation_id::text as learned_pick_designation_id,
  designation.workspace_id::text as workspace_id,
  designation.supplier_party_id::text as supplier_party_id,
  to_char(designation.designated_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as designated_at,
  designation.designated_by_principal_id::text as designated_by_principal_id,
  designation.cause`;

function designationOf(row: DesignationRow): LearnedPickDesignationRecord {
  return {
    learnedPickDesignationId: bigintValue(row.learned_pick_designation_id),
    workspaceId: bigintValue(row.workspace_id),
    supplierPartyId: bigintValue(row.supplier_party_id),
    designatedAt: instantOf(row.designated_at),
    designatedByPrincipalId: bigintValue(row.designated_by_principal_id),
    cause: row.cause,
  };
}

export class DrizzleLearnedPickDesignationStore implements LearnedPickDesignationStore {
  async workspaceExists(transaction: TransactionHandle, workspaceId: bigint): Promise<boolean> {
    return rows(await execute(transaction, sql`
      select 1 from app.workspace workspace where workspace.workspace_id = ${workspaceId}::bigint`)).length > 0;
  }

  async findCurrent(transaction: TransactionHandle, workspaceId: bigint): Promise<LearnedPickDesignationRecord | null> {
    const [row] = rows<DesignationRow>(await execute(transaction, sql`
      select ${COLUMNS}
        from app.learned_pick_designation designation
       where designation.workspace_id = ${workspaceId}::bigint and designation.ended_at is null`));
    return row === undefined ? null : designationOf(row);
  }

  async designate(transaction: TransactionHandle, input: {
    readonly workspaceId: bigint;
    readonly supplierPartyId: bigint;
    readonly cause: LearnedPickDesignationCause;
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<LearnedPickDesignationRecord> {
    await this.end(transaction, input, sql`null`);
    const [row] = rows<DesignationRow>(await execute(transaction, sql`
      insert into app.learned_pick_designation as designation
             (workspace_id, supplier_party_id, designated_at, designated_by_principal_id, cause)
      values (${input.workspaceId}::bigint, ${input.supplierPartyId}::bigint, ${input.at.toString()}::timestamptz,
              ${input.actorPrincipalId}::bigint, ${input.cause})
      returning ${COLUMNS}`));
    if (row === undefined) throw new Error("학습 지정 INSERT가 줄을 돌려주지 않았다");
    return designationOf(row);
  }

  async endByLink(transaction: TransactionHandle, input: {
    readonly workspaceId: bigint;
    readonly businessNumberLinkId: bigint;
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<void> {
    await this.end(transaction, input, sql`${input.businessNumberLinkId}::bigint`);
  }

  async listEndedByLink(transaction: TransactionHandle, businessNumberLinkId: bigint): Promise<readonly LearnedPickDesignationRecord[]> {
    return rows<DesignationRow>(await execute(transaction, sql`
      select ${COLUMNS}
        from app.learned_pick_designation designation
       where designation.ended_by_business_number_link_id = ${businessNumberLinkId}::bigint
       order by designation.learned_pick_designation_id`)).map(designationOf);
  }

  /** 지금 줄을 닫는다. 지정 시각보다 이른 시각으로 닫지 않는다(시계가 어긋나도 표의 순서 check를 지킨다). */
  private async end(
    transaction: TransactionHandle,
    input: { readonly workspaceId: bigint; readonly actorPrincipalId: bigint; readonly at: Temporal.Instant },
    linkId: SQL,
  ): Promise<void> {
    await execute(transaction, sql`
      update app.learned_pick_designation
         set ended_at = greatest(${input.at.toString()}::timestamptz, designated_at),
             ended_by_principal_id = ${input.actorPrincipalId}::bigint,
             ended_by_business_number_link_id = ${linkId}
       where workspace_id = ${input.workspaceId}::bigint and ended_at is null`);
  }
}

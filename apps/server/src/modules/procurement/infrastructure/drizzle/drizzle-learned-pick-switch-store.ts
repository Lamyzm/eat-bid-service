/**
 * @module 책임: 학습 맞춤 스위치 port를 `app.learned_pick_enablement`의 켜진 줄 조회·INSERT·끄기 UPDATE로 구현한다(ADR 0076 결정 7).
 *
 * 줄을 지우지 않는다. 끄기는 끈 시각과 끈 운영자를 채우는 UPDATE이고, 워크스페이스마다 켜진 줄 하나는 표의 부분 unique가 지킨다.
 */
import { sql, type SQL } from "drizzle-orm";
import type { Temporal } from "@eatbid/domain";

import { transactionDatabase, type TransactionHandle } from "../../../../platform/database/unit-of-work";
import { instantOf, UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";
import type {
  LearnedPickSwitchListRecord,
  LearnedPickSwitchRecord,
  LearnedPickSwitchStore,
} from "../../application/learned-pick-switch-store";
import type { AuctionReadDatabase } from "./drizzle-auction-reader";
import { observedBusinessNumber } from "./drizzle-operator-firm-reader";
import { latestSupplierLabelLateral } from "./operator-firm-queries";
import { bigintValue, observedLabel } from "./postgres-row-values";

type SwitchRow = Readonly<{
  workspace_id: string;
  supplier_party_id: string;
  enabled_at: string;
  enabled_by_principal_id: string;
}>;

type SwitchListRow = SwitchRow & Readonly<{
  workspace_name: string;
  supplier_label: string | null;
  business_number_code: string | null;
}>;

function rows<Row>(result: unknown): readonly Row[] {
  return Array.isArray(result) ? result as Row[] : [];
}

function execute(transaction: TransactionHandle, query: SQL): Promise<unknown> {
  return (transactionDatabase(transaction) as AuctionReadDatabase).execute(query);
}

function switchOf(row: SwitchRow): LearnedPickSwitchRecord {
  return {
    workspaceId: bigintValue(row.workspace_id),
    supplierPartyId: bigintValue(row.supplier_party_id),
    enabledAt: instantOf(row.enabled_at),
    enabledByPrincipalId: bigintValue(row.enabled_by_principal_id),
  };
}

const SWITCH_COLUMNS = sql`
  enablement.workspace_id::text as workspace_id,
  enablement.supplier_party_id::text as supplier_party_id,
  to_char(enablement.enabled_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as enabled_at,
  enablement.enabled_by_principal_id::text as enabled_by_principal_id`;

export class DrizzleLearnedPickSwitchStore implements LearnedPickSwitchStore {
  async findEnabled(transaction: TransactionHandle, workspaceId: bigint): Promise<LearnedPickSwitchRecord | null> {
    const [row] = rows<SwitchRow>(await execute(transaction, sql`
      select ${SWITCH_COLUMNS}
        from app.learned_pick_enablement enablement
       where enablement.workspace_id = ${workspaceId}::bigint and enablement.disabled_at is null`));
    return row === undefined ? null : switchOf(row);
  }

  async listEnabled(transaction: TransactionHandle, limit: number): Promise<readonly LearnedPickSwitchListRecord[]> {
    const result = await execute(transaction, sql`
      select ${SWITCH_COLUMNS},
             workspace.name as workspace_name,
             label.supplier_label,
             number.code as business_number_code
        from app.learned_pick_enablement enablement
        join app.workspace workspace on workspace.workspace_id = enablement.workspace_id
        left join core.supplier_party party on party.supplier_party_id = enablement.supplier_party_id
        left join core.code_value number on number.code_value_id = party.business_number_code_value_id
        left join ${latestSupplierLabelLateral(sql`enablement.supplier_party_id`, null)} label on true
       where enablement.disabled_at is null
       order by enablement.enabled_at desc, enablement.workspace_id desc
       limit ${limit}`);
    return rows<SwitchListRow>(result).map((row) => ({
      ...switchOf(row),
      workspaceName: row.workspace_name,
      supplierLabel: observedLabel(row.supplier_label),
      businessNumber: observedBusinessNumber(row.business_number_code),
    }));
  }

  async findWorkspaceName(transaction: TransactionHandle, workspaceId: bigint): Promise<string | null> {
    const [row] = rows<{ name: string }>(await execute(transaction, sql`
      select workspace.name from app.workspace workspace where workspace.workspace_id = ${workspaceId}::bigint`));
    return row?.name ?? null;
  }

  async enable(transaction: TransactionHandle, input: {
    readonly workspaceId: bigint;
    readonly supplierPartyId: bigint;
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<void> {
    await execute(transaction, sql`
      insert into app.learned_pick_enablement (workspace_id, supplier_party_id, enabled_at, enabled_by_principal_id)
      values (${input.workspaceId}::bigint, ${input.supplierPartyId}::bigint, ${input.at.toString()}::timestamptz,
              ${input.actorPrincipalId}::bigint)`);
  }

  async disable(transaction: TransactionHandle, input: {
    readonly workspaceId: bigint;
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<boolean> {
    const result = await execute(transaction, sql`
      update app.learned_pick_enablement
         set disabled_at = greatest(${input.at.toString()}::timestamptz, enabled_at),
             disabled_by_principal_id = ${input.actorPrincipalId}::bigint
       where workspace_id = ${input.workspaceId}::bigint and disabled_at is null
       returning learned_pick_enablement_id`);
    return rows(result).length > 0;
  }
}

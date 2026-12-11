/**
 * @module 책임: 고객 한 명의 계정 쪽 변경 기록 port를 각 소유 표(사업장 등록·빼기, 넣을 지역 변경 이력, 계정의 빼기 열)에서 읽고,
 * `새 고객에서 빼기`를 계정 행 잠금 아래 한 거래로 쓴다(ADR 0094 결정 1·4).
 *
 * 왜 빼기와 사건 줄이 한 거래인가: 빼기만 남고 사건이 빠지면 텔레그램 아침 묶음이 그 고객을 계속 "처리 안 한 새 고객"으로 올리고, 사건만 남으면
 * 알림은 멈췄는데 화면은 새 고객이라 말한다. 사건 줄은 사용자가 넣은 글을 싣지 않는다(텔레그램으로 나가는 표).
 */
import { sql } from "drizzle-orm";

import type {
  DismissNewCustomerResult,
  OperatorBusinessRevokerRecord,
  OperatorCustomerChangeRecord,
  OperatorCustomerChangeStore,
  OperatorCustomerChangesRow,
  OperatorNewCustomerRecord,
} from "../../application/operator-customer-changes";
import { UTC_INSTANT_FORMAT, identifier, instantOf, rows, type AccountDatabase } from "./account-sql";
import { newCustomerCondition, passHistoryExists } from "./new-customer-sql";

type WorkspaceRow = Readonly<{ is_new: boolean; dismissed_at: string | null; has_pass: boolean }>;

type ChangeRow = Readonly<{
  kind: OperatorCustomerChangeRecord["kind"];
  occurred_at: string;
  registered_business_id: string | null;
  business_number: string | null;
  revoker: OperatorBusinessRevokerRecord | null;
  added: readonly (string | bigint)[] | string | null;
  removed: readonly (string | bigint)[] | string | null;
}>;

/** driver가 bigint[]를 배열로 주지 않고 리터럴 문자열(`{1,2}`)로 줄 때가 있어 둘 다 받는다. */
function bigintList(value: readonly (string | bigint)[] | string | null): readonly bigint[] {
  if (value === null) return [];
  if (Array.isArray(value)) return value.map((item) => identifier(item));
  const inner = String(value).replace(/^\{|\}$/g, "");
  return inner === "" ? [] : inner.split(",").map((item) => identifier(item));
}

function required<A>(value: A | null, what: string): A {
  if (value === null) throw new TypeError(`Operator customer change is missing ${what}`);
  return value;
}

function changeOf(row: ChangeRow): OperatorCustomerChangeRecord {
  const occurredAt = instantOf(row.occurred_at);
  if (row.kind === "new-customer-dismissed") return { kind: row.kind, occurredAt };
  const registeredBusinessId = identifier(required(row.registered_business_id, "business"));
  const businessNumber = required(row.business_number, "business number");
  switch (row.kind) {
    case "business-registered":
      return { kind: row.kind, occurredAt, registeredBusinessId, businessNumber };
    case "business-revoked":
      return { kind: row.kind, occurredAt, registeredBusinessId, businessNumber, revoker: required(row.revoker, "revoker") };
    case "area-changed":
      return {
        kind: row.kind,
        occurredAt,
        registeredBusinessId,
        businessNumber,
        addedCodeValueIds: bigintList(row.added),
        removedCodeValueIds: bigintList(row.removed),
      };
  }
}

export class DrizzleOperatorCustomerChangeStore implements OperatorCustomerChangeStore {
  constructor(private readonly database: AccountDatabase) {}

  async find(workspaceId: bigint, limit: number): Promise<OperatorCustomerChangesRow | null> {
    const workspace = rows<WorkspaceRow>(await this.database.execute(sql`
      select ${newCustomerCondition(sql`workspace`)} as is_new,
             ${passHistoryExists(sql`workspace.workspace_id`)} as has_pass,
             to_char(workspace.new_customer_dismissed_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as dismissed_at
        from app.workspace workspace
       where workspace.workspace_id = ${workspaceId}
    `))[0];
    if (workspace === undefined) return null;
    const newCustomer: OperatorNewCustomerRecord = workspace.is_new
      ? { state: "new" }
      // 빼기를 눌렀어도 그 뒤 이용권을 받았으면 새 고객 판정 밖이다. `확인함`은 아직 이용권이 없을 때만 보인다.
      : workspace.dismissed_at !== null && !workspace.has_pass
        ? { state: "dismissed", dismissedAt: instantOf(workspace.dismissed_at) }
        : { state: "none" };

    // 같은 시각이면 등록 → 지역 → 빼기 차례로 둔다(한 거래에서 일어난 일의 순서). 응답은 최근 순이다.
    const changes = rows<ChangeRow>(await this.database.execute(sql`
      with business as (
        select registered_business_id, business_number, registered_at, revoked_at, revoked_by_principal_id
          from app.registered_business
         where workspace_id = ${workspaceId}
      ), change as (
        select 'business-registered' as kind, business.registered_at as occurred_at, 1 as tie,
               business.registered_business_id, business.business_number,
               null::text as revoker, null::bigint[] as added, null::bigint[] as removed
          from business
        union all
        select 'business-revoked', business.revoked_at, 3,
               business.registered_business_id, business.business_number,
               case
                 when business.revoked_by_principal_id is null then 'unknown'
                 when exists (
                   select 1 from app.workspace_membership member
                    where member.workspace_id = ${workspaceId}
                      and member.principal_id = business.revoked_by_principal_id
                 ) then 'customer'
                 else 'operator'
               end,
               null, null
          from business
         where business.revoked_at is not null
        union all
        select 'area-changed', area.changed_at, 2,
               business.registered_business_id, business.business_number,
               null, area.added_code_value_ids, area.removed_code_value_ids
          from app.registered_business_area_change area
          join business on business.registered_business_id = area.registered_business_id
        union all
        select 'new-customer-dismissed', workspace.new_customer_dismissed_at, 4, null, null, null, null, null
          from app.workspace workspace
         where workspace.workspace_id = ${workspaceId}
           and workspace.new_customer_dismissed_at is not null
      )
      select kind,
             to_char(occurred_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as occurred_at,
             registered_business_id::text as registered_business_id,
             business_number::text as business_number,
             revoker,
             added::text[] as added,
             removed::text[] as removed
        from change
       order by change.occurred_at desc, change.tie desc, change.registered_business_id desc nulls first
       limit ${limit}
    `));
    return { newCustomer, changes: changes.map(changeOf) };
  }

  dismiss(workspaceId: bigint, actorPrincipalId: bigint): Promise<DismissNewCustomerResult> {
    return this.database.transaction(async (transaction) => {
      // 잠금과 판정을 다른 문장으로 나눈다. 이용권 발급도 이 행을 잠그지만 고치지는 않으므로, 한 문장에서 잠그고 판정하면
      // 잠금을 기다린 뒤에도 문장 시작 때의 snapshot으로 이용권 이력을 본다(READ COMMITTED). 잠근 뒤의 다음 문장은 발급
      // commit을 보므로 "이용권 받은 고객을 빼기"가 남지 않는다.
      const held = rows<{ workspace_id: string }>(await transaction.execute(sql`
        select workspace_id::text as workspace_id from app.workspace where workspace_id = ${workspaceId} for update
      `));
      if (held.length === 0) return "not-found";
      const locked = rows<{ is_new: boolean; dismissed: boolean }>(await transaction.execute(sql`
        select ${newCustomerCondition(sql`workspace`)} as is_new,
               workspace.new_customer_dismissed_at is not null as dismissed
          from app.workspace workspace
         where workspace.workspace_id = ${workspaceId}
      `))[0];
      if (locked === undefined) return "not-found";
      if (locked.dismissed) return "dismissed";
      if (!locked.is_new) return "not-new";
      await transaction.execute(sql`
        update app.workspace
           set new_customer_dismissed_at = now(), new_customer_dismissed_by_principal_id = ${actorPrincipalId}
         where workspace_id = ${workspaceId}
      `);
      // 텔레그램 감시가 이 줄로 그 고객을 아침 묶음에서 뺀다. 상호·번호는 싣지 않는다 — 감시는 고객 번호만 대조한다.
      await transaction.execute(sql`
        insert into app.operator_event (workspace_id, kind, occurred_at)
        values (${workspaceId}, 'customer_dismissed', now())
      `);
      return "dismissed";
    });
  }
}

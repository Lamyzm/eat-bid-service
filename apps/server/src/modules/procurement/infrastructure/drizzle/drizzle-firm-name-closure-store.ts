/**
 * @module 책임: 업체 이름 닫힘 기록(`app.firm_name_closure`)에서 지금 닫힌 업체를 읽고, 운영자의 닫기·되돌리기를 덧붙이는 Drizzle 구현이다(#681).
 */
import { sql, type SQL } from "drizzle-orm";

import type { FirmNameClosureReader } from "../../application/firm-name-disclosure";
import type {
  FirmNameClosureChange,
  FirmNameClosureRecordResult,
  FirmNameClosureStore,
} from "../../application/firm-name-closure-store";
import { bigintValue } from "./postgres-row-values";

export interface FirmNameClosureDatabase {
  execute(query: SQL): Promise<unknown>;
  transaction<A>(work: (transaction: FirmNameClosureDatabase) => Promise<A>): Promise<A>;
}

function rows<Row>(result: unknown): readonly Row[] {
  return Array.isArray(result) ? result as Row[] : [];
}

function partyArray(ids: readonly bigint[]): SQL {
  return sql`array[${sql.join(ids.map((id) => sql`${id}`), sql`, `)}]::bigint[]`;
}

export class DrizzleFirmNameClosureStore implements FirmNameClosureReader, FirmNameClosureStore {
  constructor(private readonly database: FirmNameClosureDatabase) {}

  async closedAmong(supplierPartyIds: readonly bigint[]): Promise<ReadonlySet<bigint>> {
    if (supplierPartyIds.length === 0) return new Set();
    // 업체마다 가장 나중 줄 하나를 색인(supplier_party_id, occurred_at desc, id desc)으로 집는다. 같은 시각 두 줄은 나중 id가 이긴다.
    const result = await this.database.execute(sql`
      select latest.supplier_party_id::text as supplier_party_id
        from unnest(${partyArray(supplierPartyIds)}) as asked(supplier_party_id)
        cross join lateral (
          select closure.supplier_party_id, closure.kind
            from app.firm_name_closure closure
           where closure.supplier_party_id = asked.supplier_party_id
           order by closure.occurred_at desc, closure.firm_name_closure_id desc
           limit 1
        ) latest
       where latest.kind = 'closed'`);
    return new Set(rows<{ supplier_party_id: string }>(result).map((row) => bigintValue(row.supplier_party_id)));
  }

  /**
   * 업체를 잠그고 지금 상태를 본 뒤 한 줄을 덧붙인다. 이미 닫힌 업체를 또 닫거나 열린 업체를 되돌리면 쓰지 않는다 — 같은 요청이 두 번
   * 와도 기록이 한 번이다. 업체 존재도 같은 문장 흐름에서 본다(FK를 걸지 않아서다).
   */
  async record(change: FirmNameClosureChange): Promise<FirmNameClosureRecordResult> {
    return await this.database.transaction(async (transaction) => {
      const party = rows<{ supplier_party_id: string }>(await transaction.execute(sql`
        select party.supplier_party_id::text as supplier_party_id
          from core.supplier_party party
         where party.supplier_party_id = ${change.supplierPartyId}`));
      if (party.length === 0) return { kind: "firm-not-found" };
      // 같은 업체의 동시 처리 둘이 같은 "지금 상태"를 읽고 둘 다 쓰지 않게 업체 단위 advisory lock으로 줄 세운다.
      await transaction.execute(sql`select pg_advisory_xact_lock(hashtextextended('firm_name_closure', ${change.supplierPartyId}))`);
      const latest = rows<{ kind: string }>(await transaction.execute(sql`
        select closure.kind
          from app.firm_name_closure closure
         where closure.supplier_party_id = ${change.supplierPartyId}
         order by closure.occurred_at desc, closure.firm_name_closure_id desc
         limit 1`))[0]?.kind ?? "reopened";
      if (latest === change.kind) return { kind: "unchanged" };
      await transaction.execute(sql`
        insert into app.firm_name_closure
          (supplier_party_id, kind, verification, reason, actor_principal_id, occurred_at)
        values (
          ${change.supplierPartyId}, ${change.kind},
          ${change.kind === "closed" ? change.verification : null},
          ${change.reason}, ${change.actorPrincipalId}, ${change.occurredAt.toString()}::timestamptz
        )`);
      return { kind: "recorded" };
    });
  }

  async isClosed(supplierPartyId: bigint): Promise<boolean> {
    return (await this.closedAmong([supplierPartyId])).has(supplierPartyId);
  }
}


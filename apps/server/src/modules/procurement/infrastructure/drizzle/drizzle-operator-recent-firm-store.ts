/**
 * @module 책임: 운영자 최근 본 업체 port를 `app.operator_recent_firm`의 upsert·잘라 내기와 업체 정체성을 붙인 조회로 구현한다(#251).
 */
import { sql, type SQL } from "drizzle-orm";
import type { Temporal } from "@eatbid/domain";

import { instantOf, UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";
import type { OperatorRecentFirmRecord, OperatorRecentFirmStore } from "../../application/operator-recent-firm-store";
import { observedBusinessNumber } from "./drizzle-operator-firm-reader";
import { latestSupplierLabelLateral } from "./operator-firm-queries";
import { bigintValue, observedLabel } from "./postgres-row-values";

export interface OperatorRecentFirmDatabase {
  execute(query: SQL): Promise<unknown>;
  transaction<A>(work: (transaction: OperatorRecentFirmDatabase) => Promise<A>): Promise<A>;
}

type RecentRow = Readonly<{
  supplier_party_id: string;
  viewed_at: string;
  business_number_code: string | null;
  supplier_label: string | null;
}>;

function rows<Row>(result: unknown): readonly Row[] {
  return Array.isArray(result) ? result as Row[] : [];
}

export class DrizzleOperatorRecentFirmStore implements OperatorRecentFirmStore {
  constructor(private readonly database: OperatorRecentFirmDatabase) {}

  async list(principalId: bigint, limit: number): Promise<readonly OperatorRecentFirmRecord[]> {
    const result = await this.database.execute(sql`
      select recent.supplier_party_id::text as supplier_party_id,
             to_char(recent.viewed_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as viewed_at,
             number.code as business_number_code,
             label.supplier_label
        from app.operator_recent_firm recent
        left join core.supplier_party party on party.supplier_party_id = recent.supplier_party_id
        left join core.code_value number on number.code_value_id = party.business_number_code_value_id
        left join ${latestSupplierLabelLateral(sql`recent.supplier_party_id`, null)} label on true
       where recent.principal_id = ${principalId}
       order by recent.viewed_at desc, recent.supplier_party_id desc
       limit ${limit}`);
    return rows<RecentRow>(result).map((row) => ({
      supplierPartyId: bigintValue(row.supplier_party_id),
      supplierLabel: observedLabel(row.supplier_label),
      businessNumber: observedBusinessNumber(row.business_number_code),
      viewedAt: instantOf(row.viewed_at),
    }));
  }

  /**
   * 남기기와 잘라 내기를 한 transaction에서 한다. 둘 사이에 다른 요청이 끼면 열 개를 넘긴 채 끝나거나 방금 남긴 줄이 잘릴 수 있다.
   * 업체 존재는 같은 문장에서 본다 — 없는 업체면 넣을 행이 없어 아무것도 쓰지 않는다.
   */
  async record(input: {
    readonly principalId: bigint;
    readonly supplierPartyId: bigint;
    readonly viewedAt: Temporal.Instant;
    readonly keep: number;
  }): Promise<"recorded" | "firm-not-found"> {
    return await this.database.transaction(async (transaction) => {
      const upserted = rows<{ supplier_party_id: string }>(await transaction.execute(sql`
        insert into app.operator_recent_firm (principal_id, supplier_party_id, viewed_at)
        select ${input.principalId}::bigint, party.supplier_party_id, ${input.viewedAt.toString()}::timestamptz
          from core.supplier_party party
         where party.supplier_party_id = ${input.supplierPartyId}
        on conflict (principal_id, supplier_party_id) do update set viewed_at = excluded.viewed_at
        returning supplier_party_id::text as supplier_party_id`));
      if (upserted.length === 0) return "firm-not-found";
      await transaction.execute(sql`
        delete from app.operator_recent_firm stale
         where stale.principal_id = ${input.principalId}
           and stale.supplier_party_id not in (
             select kept.supplier_party_id
               from app.operator_recent_firm kept
              where kept.principal_id = ${input.principalId}
              order by kept.viewed_at desc, kept.supplier_party_id desc
              limit ${input.keep})`);
      return "recorded";
    });
  }
}

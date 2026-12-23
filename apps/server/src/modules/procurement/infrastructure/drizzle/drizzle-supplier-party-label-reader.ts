/**
 * @module 책임: 업체 라벨 port를 업체 id 배열 하나와 장부의 업체 이름 SQL(`supplierPartyLabelSql`)로 구현한다. 이름 규칙은 장부·업체 화면과
 * 한 곳(`organization-label-sql.ts`)에서 정한다.
 */
import { sql } from "drizzle-orm";

import type { SupplierPartyLabelReader } from "../../application/supplier-party-label-reader";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import { rowsOf } from "./drizzle-auction-ledger-reader";
import { supplierPartyLabelSql } from "./organization-label-sql";
import { bigintValue, observedLabel } from "./postgres-row-values";

export class DrizzleSupplierPartyLabelReader implements SupplierPartyLabelReader {
  async findLabels(snapshot: TransactionHandle, supplierPartyIds: readonly bigint[]): Promise<ReadonlyMap<bigint, string | null>> {
    const ids = [...new Set(supplierPartyIds)];
    if (ids.length === 0) return new Map();
    const rows = await rowsOf<{ supplier_party_id: string | bigint; label: string | null }>(snapshot, sql`
      select party.supplier_party_id, ${supplierPartyLabelSql(sql`party.supplier_party_id`)} as label
        from unnest(${bigintArrayLiteral(ids)}::bigint[]) as party(supplier_party_id)
    `);
    return new Map(rows.map((row) => [bigintValue(row.supplier_party_id), observedLabel(row.label)]));
  }
}

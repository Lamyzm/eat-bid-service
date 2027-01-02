/** @module 책임: 투찰 기록 링크 port를 `app.firm_record_link`로 구현한다(ADR 0163). */
import type { Temporal } from "@eatbid/domain";
import { sql } from "drizzle-orm";

import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { at, identifier, instantOf, rows, UTC_INSTANT_FORMAT, type AccountDatabase } from "../../../infrastructure/drizzle/account-sql";
import type { FirmRecordLinkStore } from "../../application/firm-record-link-store";
import type { RecordLink } from "../../domain/record-link";

interface LinkRow {
  readonly token: string;
  readonly expires_at: string;
}

type Input<Method extends "open" | "revoke"> = Parameters<FirmRecordLinkStore[Method]>[1];

const database = (transaction: TransactionHandle) => transactionDatabase(transaction) as AccountDatabase;

const linkColumns = sql`link.token, to_char(link.expires_at at time zone 'UTC', ${UTC_INSTANT_FORMAT}) as expires_at`;
const linkOf = (row: LinkRow): RecordLink => ({ token: row.token, expiresAt: instantOf(row.expires_at) });

export class DrizzleFirmRecordLinkStore implements FirmRecordLinkStore {
  async current(transaction: TransactionHandle, supplierPartyId: bigint): Promise<RecordLink | null> {
    const [row] = rows<LinkRow>(await database(transaction).execute(sql`
      select ${linkColumns}
        from app.firm_record_link link
       where link.supplier_party_id = ${supplierPartyId}::bigint and link.revoked_at is null
    `));
    return row === undefined ? null : linkOf(row);
  }

  /** 두 운영자가 같은 업체를 동시에 눌러도 유일 색인이 둘째를 기한 늘리기로 돌려 둘이 같은 링크를 받는다. */
  async open(transaction: TransactionHandle, { supplierPartyId, principalId, at: now, link }: Input<"open">): Promise<RecordLink> {
    const [row] = rows<LinkRow>(await database(transaction).execute(sql`
      insert into app.firm_record_link as link (supplier_party_id, token, expires_at, created_at, created_by_principal_id)
      values (${supplierPartyId}, ${link.token}, ${at(link.expiresAt)}, ${at(now)}, ${principalId})
      on conflict (supplier_party_id) where revoked_at is null do update
        set expires_at = greatest(link.expires_at, excluded.expires_at)
      returning ${linkColumns}
    `));
    if (row === undefined) throw new TypeError("Firm record link was not stored");
    return linkOf(row);
  }

  async revoke(transaction: TransactionHandle, { supplierPartyId, principalId, at: now }: Input<"revoke">): Promise<void> {
    await database(transaction).execute(sql`
      update app.firm_record_link
         set revoked_at = ${at(now)}, revoked_by_principal_id = ${principalId}
       where supplier_party_id = ${supplierPartyId}::bigint and revoked_at is null
    `);
  }

  async openedFirm(transaction: TransactionHandle, token: string, now: Temporal.Instant): Promise<bigint | null> {
    const [row] = rows<{ readonly supplier_party_id: string }>(await database(transaction).execute(sql`
      select link.supplier_party_id::text
        from app.firm_record_link link
       where link.token = ${token} and link.revoked_at is null and link.expires_at > ${at(now)}
    `));
    return row === undefined ? null : identifier(row.supplier_party_id);
  }
}

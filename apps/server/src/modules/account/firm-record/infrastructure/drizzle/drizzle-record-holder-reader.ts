/** @module 책임: 기록 주인의 이름과 사업자번호를 관측에서, 연락할 번호를 운영자 설정에서 읽는다(ADR 0163). */
import { sql } from "drizzle-orm";

import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { rows, type AccountDatabase } from "../../../infrastructure/drizzle/account-sql";
import { readSupplierLabels } from "../../../infrastructure/drizzle/registered-business-queries";
import type { RecordHolder, RecordHolderReader } from "../../application/record-holder-reader";

interface HolderRow {
  readonly business_number: string | null;
  readonly contact_phone_number: string | null;
}

export class DrizzleRecordHolderReader implements RecordHolderReader {
  async holder(transaction: TransactionHandle, supplierPartyId: bigint): Promise<RecordHolder> {
    const database = transactionDatabase(transaction) as AccountDatabase;
    const [row] = rows<HolderRow>(await database.execute(sql`
      select number.code as business_number,
             (select setting.phone_number from app.operator_contact_setting setting) as contact_phone_number
        from core.supplier_party party
        left join core.code_value number on number.code_value_id = party.business_number_code_value_id
       where party.supplier_party_id = ${supplierPartyId}::bigint
    `));
    if (row === undefined) throw new TypeError("Firm of the record link does not exist");
    const labels = await readSupplierLabels(database, [supplierPartyId]);
    return {
      name: labels.get(supplierPartyId) || null,
      businessNumber: row.business_number,
      contactPhoneNumber: row.contact_phone_number,
    };
  }
}

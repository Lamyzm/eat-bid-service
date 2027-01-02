/** @module 책임: 업체 전화번호 port를 통화와 함께 쓰는 칸 SQL과 업체 잠금으로 구현한다(ADR 0160). */
import { sql } from "drizzle-orm";

import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { at, type AccountDatabase } from "../../../infrastructure/drizzle/account-sql";
import { firmNoteLockKey } from "../../../infrastructure/drizzle/drizzle-operator-note-store";
import type { FirmPhoneEntry } from "../../../shared/firm-phones/domain/firm-phone";
import { chooseFirmPhone, readFirmPhoneHolders, readFirmPhones, removeFirmPhone, saveFirmPhone } from "../../../shared/firm-phones/infrastructure/drizzle/firm-phone-sql";
import type { FirmPhoneStore } from "../../application/firm-phone-store";

type Input<Method extends "save" | "choose" | "remove"> = Parameters<FirmPhoneStore[Method]>[1];

const database = (transaction: TransactionHandle) => transactionDatabase(transaction) as AccountDatabase;

export class DrizzleFirmPhoneStore implements FirmPhoneStore {
  async lockFirm(transaction: TransactionHandle, supplierPartyId: bigint): Promise<void> {
    await database(transaction).execute(sql`select pg_advisory_xact_lock(hashtextextended(${firmNoteLockKey(supplierPartyId)}, 0))`);
  }

  holders(transaction: TransactionHandle): Promise<readonly bigint[]> {
    return readFirmPhoneHolders(database(transaction));
  }

  entries(transaction: TransactionHandle, supplierPartyId: bigint): Promise<readonly FirmPhoneEntry[] | null> {
    return readFirmPhones(database(transaction), supplierPartyId);
  }

  save(transaction: TransactionHandle, input: Input<"save">): Promise<void> {
    return saveFirmPhone(database(transaction), { ...input, at: at(input.at) });
  }

  choose(transaction: TransactionHandle, input: Input<"choose">): Promise<void> {
    return chooseFirmPhone(database(transaction), { ...input, at: at(input.at) });
  }

  remove(transaction: TransactionHandle, input: Input<"remove">): Promise<void> {
    return removeFirmPhone(database(transaction), { ...input, at: at(input.at) });
  }
}

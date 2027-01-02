/** @module 책임: 하나뿐인 체험 계정의 번호를 `app.workspace`에서 읽는다(ADR 0159 결정 1). */
import { sql } from "drizzle-orm";

import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { identifier, rows, type AccountDatabase } from "../../../infrastructure/drizzle/account-sql";
import type { TrialAccountReader } from "../../application/trial-account";

export class DrizzleTrialAccountReader implements TrialAccountReader {
  async find(transaction: TransactionHandle): Promise<bigint | null> {
    // 종류 하나에 계정 하나뿐이다(`workspace_single_trial_key`).
    const [trial] = rows<{ workspace_id: string | bigint }>(await (transactionDatabase(transaction) as AccountDatabase).execute(sql`
      select workspace_id from app.workspace where kind = 'trial'
    `));
    return trial === undefined ? null : identifier(trial.workspace_id);
  }
}

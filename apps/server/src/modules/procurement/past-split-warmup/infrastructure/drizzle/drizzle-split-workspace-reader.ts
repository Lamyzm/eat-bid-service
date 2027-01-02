/** @module 책임: 값을 나누는 계정 목록 port를 등록 사업장과 화면 값 기록으로 구현한다(ADR 0142 결정 12, #1416). */
import { sql, type SQL } from "drizzle-orm";

import { isCustomerWorkspace } from "../../../../../platform/database/customer-workspace";
import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import type { AuctionReadDatabase } from "../../../infrastructure/drizzle/drizzle-auction-reader";
import { bigintValue } from "../../../infrastructure/drizzle/postgres-row-values";
import type { SplitWorkspaceReader } from "../../application/warm-past-splits";

export class DrizzleSplitWorkspaceReader implements SplitWorkspaceReader {
  async list(snapshot: TransactionHandle): Promise<readonly bigint[]> {
    const result = await (transactionDatabase(snapshot) as AuctionReadDatabase).execute(splitWorkspacesQuery());
    return (Array.isArray(result) ? result as readonly { readonly workspace_id: string }[] : []).map((row) => bigintValue(row.workspace_id));
  }
}

/** 계정마다 마지막 화면 값 기록은 색인의 끝 한 줄로 찾는다. 기록을 모두 훑어 묶으면 계정이 늘수록 느려진다. */
export function splitWorkspacesQuery(): SQL {
  return sql`
    select business.workspace_id::text as workspace_id
      from app.registered_business business
     where business.revoked_at is null
       and ${isCustomerWorkspace(sql`business.workspace_id`)}
     group by business.workspace_id
    having count(*) > 1
     order by (select max(shown.first_served_at) from app.bid_display_record shown where shown.workspace_id = business.workspace_id) desc nulls last,
              business.workspace_id`;
}

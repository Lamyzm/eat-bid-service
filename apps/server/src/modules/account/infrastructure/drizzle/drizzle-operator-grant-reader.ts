/** @module 책임: 운영자 권한 port를 `app.operator_grant`의 회수되지 않은 행으로 판정하는 Drizzle adapter를 소유한다. */
import { sql } from "drizzle-orm";

import type { OperatorGrantReader } from "../../../../platform/auth/operator-grant-reader";
import { rows, type AccountDatabase } from "./account-sql";

export class DrizzleOperatorGrantReader implements OperatorGrantReader {
  constructor(private readonly database: AccountDatabase) {}

  async hasActiveGrant(principalId: bigint): Promise<boolean> {
    // 부여 시각이 미래인 행은 만들 수 없고(기본값 now), 회수는 행을 지우지 않고 시각을 채운다.
    // 점검 계정이나 체험 계정에 들어 있는 사람은 권한 줄이 있어도 운영자가 아니다. 권한을 묻는 모든 자리가 이 조회를 지나므로 여기서 한 번만 막는다
    // (ADR 0151·0159).
    const result = await this.database.execute(sql`
      select 1 as present
      from app.operator_grant granted
      where granted.principal_id = ${principalId}
        and granted.revoked_at is null
        and not exists (
          select 1 from app.workspace_membership membership
            join app.workspace workspace on workspace.workspace_id = membership.workspace_id
           where membership.principal_id = granted.principal_id and workspace.kind <> 'customer'
        )
      limit 1
    `);
    return rows<{ present: number }>(result).length > 0;
  }
}

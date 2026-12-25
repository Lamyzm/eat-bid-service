/** @module 책임: 계정의 지금 사업장 칸 수를 읽는 SQL 조각을 이용권, 등록과 운영자 고객 목록이 함께 쓰도록 한곳에 둔다(ADR 0146 결정 1). */
import { sql, type SQL } from "drizzle-orm";

/** 지금 칸 수는 그 계정의 가장 나중 줄이다. 정한 적이 없으면 null이다. `workspaceId`는 계정 번호 열이나 값이다. */
export function decidedBusinessSlots(workspaceId: SQL): SQL {
  return sql`(
    select change.slots
      from app.account_business_slot_change change
     where change.workspace_id = ${workspaceId}
     order by change.account_business_slot_change_id desc
     limit 1)`;
}

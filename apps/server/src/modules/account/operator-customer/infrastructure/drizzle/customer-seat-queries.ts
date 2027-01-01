/** @module 책임: 운영자 고객 목록이 고객마다 지금 든 자리가 있는지와 그 자리의 지역을 `app.account_seat`에서 읽는다(ADR 0152, #1600). 자리를 넣고 빼는 일은 하지 않는다. */
import { sql, type SQL } from "drizzle-orm";

import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";
import type { CodeReferenceRecord } from "../../../../procurement/application/auction-reader";
import { identifier, rows, type AccountDatabase } from "../../../infrastructure/drizzle/account-sql";

/** 지금 든 자리가 하나라도 있는지다. `workspaceId`는 계정 번호 열이나 값이다. */
export function hasCurrentSeat(workspaceId: SQL): SQL {
  return sql`exists (select 1 from app.account_seat seat where seat.workspace_id = ${workspaceId} and seat.removed_at is null)`;
}

/** 고객마다 지금 든 자리의 지역이다. 품목이 여럿이어도 지역마다 한 줄이고 지역 코드 순이다. 자리가 없는 고객은 들어 있지 않다. */
export async function seatAreasOf(
  database: AccountDatabase,
  workspaceIds: readonly bigint[],
): Promise<ReadonlyMap<bigint, readonly CodeReferenceRecord[]>> {
  const areas = new Map<bigint, CodeReferenceRecord[]>();
  if (workspaceIds.length === 0) return areas;
  const found = rows<{ workspace_id: string | bigint; code_value_id: string | bigint; code: string; scheme: string; label: string | null }>(
    await database.execute(sql`
      select seat.workspace_id, area.code_value_id, area.code, scheme.namespace as scheme,
             (select observation.label from core.code_label_observation observation
               where observation.code_value_id = area.code_value_id
               order by observation.observed_at desc, observation.code_label_observation_id desc limit 1) as label
        from (select distinct workspace_id, region_code_value_id
                from app.account_seat
               where removed_at is null and workspace_id = any(${bigintArrayLiteral(workspaceIds)}::bigint[])) seat
        join core.code_value area on area.code_value_id = seat.region_code_value_id
        join core.code_scheme scheme on scheme.code_scheme_id = area.code_scheme_id
       order by seat.workspace_id, area.code
    `),
  );
  for (const row of found) {
    const workspaceId = identifier(row.workspace_id);
    const own = areas.get(workspaceId) ?? [];
    own.push({ codeValueId: identifier(row.code_value_id), code: row.code, scheme: row.scheme, label: row.label });
    areas.set(workspaceId, own);
  }
  return areas;
}

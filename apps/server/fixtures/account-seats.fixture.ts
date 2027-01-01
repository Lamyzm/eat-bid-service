/** 통합 시험과 측정 스크립트가 계정을 자리에 넣는 한 곳이다(ADR 0152). 운영자 API를 거치지 않고 줄을 바로 적는다. */
import type { TestSql } from "./disposable-database.fixture";

/** 계정을 이 참가제한지역들의 자리에 넣는다. 값은 품목을 보지 않으므로(ADR 0156 결정 1) 품목은 체계의 첫 코드 하나로 둔다. */
export async function seatAccount(owner: TestSql, input: {
  readonly workspaceId: bigint | string;
  readonly principalId: bigint | string;
  readonly areaCodeValueIds: readonly (bigint | string)[];
  readonly addedAt?: string;
}): Promise<void> {
  for (const area of input.areaCodeValueIds) {
    await owner`
      insert into app.account_seat (workspace_id, region_code_value_id, item_code_value_id, added_at, added_by_principal_id)
      select ${String(input.workspaceId)}::bigint, ${String(area)}::bigint, min(item.code_value_id), ${input.addedAt ?? "2026-09-01T00:00:00Z"}::timestamptz, ${String(input.principalId)}::bigint
        from core.code_value item join core.code_scheme scheme on scheme.code_scheme_id = item.code_scheme_id
       where scheme.namespace = 'eatbid:auction-item'`;
  }
}

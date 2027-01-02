/**
 * @module 책임: 업체 검색 하루 횟수 port를 `app.firm_search_usage`의 원자적 upsert로 구현한다(#936).
 *
 * 판정과 증가가 한 문장이다. 상한에 닿은 줄은 `do update … where`가 고치지 않아 `returning`이 비고, 그것이 "다 씀"이다 — 읽고 나서 쓰면 동시
 * 요청 둘이 같은 수를 읽고 함께 상한을 넘는다. 고객이 아닌 계정(점검 계정과 체험 계정)의 찾기는 세지 않고 늘 0번으로 답한다(ADR 0151·0159).
 */
import { sql, type SQL } from "drizzle-orm";

import type { FirmSearchUsageStore } from "../../application/firm-detail-reader";

export interface FirmSearchUsageDatabase {
  execute(query: SQL): Promise<unknown>;
}

function rows<Row>(result: unknown): readonly Row[] {
  return Array.isArray(result) ? result as Row[] : [];
}

export class DrizzleFirmSearchUsageStore implements FirmSearchUsageStore {
  constructor(private readonly database: FirmSearchUsageDatabase) {}

  async consume(input: { readonly principalId: bigint; readonly dayKst: string; readonly limit: number }): Promise<number | null> {
    if (input.limit < 1) return null;
    const [row] = rows<{ count: number | string }>(await this.database.execute(sql`
      with uncounted as (
        select 0 as count
          from app.principal_default_workspace home
          join app.workspace workspace on workspace.workspace_id = home.workspace_id
         where home.principal_id = ${input.principalId}::bigint and workspace.kind <> 'customer'
      ), counted as (
        insert into app.firm_search_usage as usage (principal_id, day_kst, count)
        select ${input.principalId}::bigint, ${input.dayKst}::date, 1 where not exists (select 1 from uncounted)
        on conflict (principal_id, day_kst) do update
          set count = usage.count + 1
          where usage.count < ${input.limit}
        returning usage.count
      )
      select count from counted union all select count from uncounted`));
    return row === undefined ? null : Number(row.count);
  }

  async read(input: { readonly principalId: bigint; readonly dayKst: string }): Promise<number> {
    const [row] = rows<{ count: number | string }>(await this.database.execute(sql`
      select usage.count from app.firm_search_usage usage
       where usage.principal_id = ${input.principalId} and usage.day_kst = ${input.dayKst}::date`));
    return row === undefined ? 0 : Number(row.count);
  }
}

/**
 * @module 책임: 준비 상태의 두 사실(등록 사업장별 가장 이른 eaT 관측, 취소하지 않은 이용권 줄)을 한 문장으로 읽는 SQL을 소유한다
 * (ADR 0096 결정 1, #693).
 *
 * 한 문장이라 PostgreSQL이 한 스냅샷으로 읽는다. 관측은 등록 줄(`registered_business_id`) 기준이라 사업장을 뺐다가 다시 등록하면
 * 새 등록은 `연결 전`으로 돌아간다(spec §2.1). 쓰는 표가 없다.
 */
import { sql } from "drizzle-orm";
import type { PassPeriodRecord } from "../../../entitlement/domain/pass-standing";
import type { ReadinessBusinessRecord, ReadinessFacts, ReadinessReader } from "../../application/readiness-reader";
import { UTC_INSTANT_FORMAT, identifier, instantOf, rows, type AccountDatabase } from "./account-sql";

type FactRow = Readonly<{
  kind: "business" | "pass";
  id: string | bigint;
  first_at: string | null;
  second_at: string | null;
}>;

export class DrizzleReadinessReader implements ReadinessReader {
  constructor(private readonly database: AccountDatabase) {}

  async read(workspaceId: bigint): Promise<ReadinessFacts> {
    const facts = rows<FactRow>(await this.database.execute(sql`
      select 'business' as kind,
             registration.registered_business_id as id,
             to_char(min(observation.first_observed_at) at time zone 'UTC', ${UTC_INSTANT_FORMAT}) as first_at,
             null::text as second_at
        from app.registered_business registration
        left join app.business_eat_observation observation
          on observation.registered_business_id = registration.registered_business_id
         and observation.workspace_id = registration.workspace_id
       where registration.workspace_id = ${workspaceId}::bigint and registration.revoked_at is null
       group by registration.registered_business_id
      union all
      select 'pass' as kind,
             account_pass_id as id,
             to_char(starts_at at time zone 'UTC', ${UTC_INSTANT_FORMAT}) as first_at,
             to_char(ends_at at time zone 'UTC', ${UTC_INSTANT_FORMAT}) as second_at
        from app.account_pass
       where workspace_id = ${workspaceId}::bigint and canceled_at is null
       order by kind, id
    `));
    const businesses: ReadinessBusinessRecord[] = [];
    const passes: PassPeriodRecord[] = [];
    for (const row of facts) {
      if (row.kind === "business") {
        businesses.push({
          registeredBusinessId: identifier(row.id),
          firstEatObservedAt: row.first_at === null ? null : instantOf(row.first_at),
        });
      } else {
        if (row.first_at === null || row.second_at === null) throw new TypeError("Account pass period is incomplete");
        passes.push({ startsAt: instantOf(row.first_at), endsAt: instantOf(row.second_at) });
      }
    }
    return { businesses, passes };
  }
}

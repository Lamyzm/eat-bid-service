/** @module 책임: 지역별 받을 수 port를 `app.eligibility_area_capacity_change` 읽기·쓰기와 지역마다 잡는 advisory lock으로 구현한다(ADR 0146 결정 6). */
import { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { firstRow } from "../../../../../platform/database/sql-values";
import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { eligibilityAreaCodeCte, seatAreaCte } from "../../../infrastructure/drizzle/eligibility-area-sql";
import { bigintValue, eligibilityAreaRecord, type EligibilityAreaJson } from "../../../infrastructure/drizzle/postgres-row-values";
import type { AreaCapacityChangeRecord, AreaCapacityRecord, AreaCapacityStore } from "../../application/area-capacity-store";

type DecidedRow = EligibilityAreaJson & Readonly<{ capacity: number }>;
type ChangeRow = DecidedRow & Readonly<{ previous_capacity: number | null; changed_at: string; changed_by_principal_id: string }>;

// 시각은 UTC canonical 텍스트로 좁혀 받는다. driver 시간 표현을 이름으로 부를 수 있는 파일은 정해져 있다(AGENTS 17).
const UTC_INSTANT_FORMAT = 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"';

interface CapacityDatabase {
  execute(query: SQL): Promise<unknown>;
}

function database(transaction: TransactionHandle): CapacityDatabase {
  return transactionDatabase(transaction) as CapacityDatabase;
}

async function rows<Row>(transaction: TransactionHandle, query: SQL): Promise<readonly Row[]> {
  const result = await database(transaction).execute(query);
  return Array.isArray(result) ? (result as readonly Row[]) : [];
}

/** 받을 수 줄에 지역 코드와 이름을 붙인다. 지역 이름을 고르는 규칙은 목록·분석 화면과 같은 CTE가 정한다. */
function withArea(source: SQL, columns: SQL): SQL {
  return sql`
    with ${eligibilityAreaCodeCte()}
    select area.code_value_id::text as code_value_id, area.code, area.scheme, area.label, ${columns}
      from ${source}
      join eligibility_area_code area on area.code_value_id = change.eligibility_area_code_value_id`;
}

export class DrizzleAreaCapacityStore implements AreaCapacityStore {
  async decided(transaction: TransactionHandle): Promise<readonly AreaCapacityRecord[]> {
    const latest = sql`(
      select distinct on (eligibility_area_code_value_id) eligibility_area_code_value_id, capacity
        from app.eligibility_area_capacity_change
       order by eligibility_area_code_value_id, eligibility_area_capacity_change_id desc) change`;
    return (await rows<DecidedRow>(transaction, sql`${withArea(latest, sql`change.capacity`)} order by area.code`))
      .map((row) => ({ area: eligibilityAreaRecord(row), capacity: row.capacity }));
  }

  async changes(transaction: TransactionHandle, limit: number): Promise<readonly AreaCapacityChangeRecord[]> {
    // 앞 줄의 값은 자르기 전에 읽는다. 자른 뒤에 읽으면 오래된 줄이 "정한 적 없음"으로 보인다.
    const recent = sql`(
      select eligibility_area_capacity_change_id, eligibility_area_code_value_id, capacity, changed_by_principal_id, changed_at,
             lag(capacity) over (partition by eligibility_area_code_value_id order by eligibility_area_capacity_change_id) as previous_capacity
        from app.eligibility_area_capacity_change
       order by eligibility_area_capacity_change_id desc
       limit ${limit}) change`;
    const columns = sql`change.capacity, change.previous_capacity, change.changed_by_principal_id::text as changed_by_principal_id,
      to_char(change.changed_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as changed_at`;
    return (await rows<ChangeRow>(transaction, sql`${withArea(recent, columns)} order by change.eligibility_area_capacity_change_id desc`))
      .map((row) => ({
        area: eligibilityAreaRecord(row),
        capacity: row.capacity,
        previousCapacity: row.previous_capacity,
        changedAt: Temporal.Instant.from(row.changed_at),
        actorPrincipalId: bigintValue(row.changed_by_principal_id),
      }));
  }

  async lockArea(transaction: TransactionHandle, codeValueId: bigint): Promise<boolean> {
    const known = await firstRow(database(transaction), sql`
      with ${eligibilityAreaCodeCte()}, ${seatAreaCte()}
      select 1 from seat_area where code_value_id = ${codeValueId}::bigint limit 1
    `);
    if (known === undefined) return false;
    // 처음 정하는 지역에는 잠글 행이 없다. 지역 번호로 줄을 세워야 두 운영자가 같은 값을 동시에 저장해 두 줄이 생기지 않는다.
    await database(transaction).execute(sql`
      select pg_advisory_xact_lock(hashtextextended(${`eligibility-area-capacity:${codeValueId}`}, 0))
    `);
    return true;
  }

  async decidedCapacity(transaction: TransactionHandle, codeValueId: bigint): Promise<number | null> {
    const row = await firstRow<{ readonly capacity: number }>(database(transaction), sql`
      select capacity from app.eligibility_area_capacity_change
       where eligibility_area_code_value_id = ${codeValueId}::bigint
       order by eligibility_area_capacity_change_id desc
       limit 1
    `);
    return row?.capacity ?? null;
  }

  async append(transaction: TransactionHandle, input: Parameters<AreaCapacityStore["append"]>[1]): Promise<void> {
    await database(transaction).execute(sql`
      insert into app.eligibility_area_capacity_change (eligibility_area_code_value_id, capacity, changed_by_principal_id, changed_at)
      values (${input.codeValueId}::bigint, ${input.capacity}, ${input.actorPrincipalId}::bigint, ${input.at.toString()}::timestamptz)
    `);
  }
}

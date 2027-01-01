/**
 * @module 책임: 운영 할 일의 만료 두 종류와 이용권으로 가르는 고객 집합을 `app.account_pass`·`app.account_pass_event`에서 읽는다
 * (ADR 0094 결정 1, admin-ia spec §3, #701).
 *
 * 한 계정의 판정 재료를 `standing` CTE 하나에서 만든다. 만료 7일 전·만료됨·세는 고객이 같은 재료를 써야 한 고객이 두 묶음에 동시에 들거나
 * 어디에도 안 드는 틈이 생기지 않는다.
 */
import { sql, type SQL } from "drizzle-orm";

import { isCustomerWorkspace } from "../../../../platform/database/customer-workspace";
import type { OperatorTaskPage, OperatorTaskSlice } from "../../../account/application/operator-task-reader";
import type { PassStandingRecord, PassTaskReader, PassTaskRow, PassTaskWindow } from "../../application/pass-task-reader";
import type { SeatAssignmentDatabase } from "./drizzle-seat-assignment-store";
import { instantOf, rows, utc } from "./market-seat-admin-sql";

type Count = string | bigint | number;
type Id = string | bigint;

/** 만료일 창이다. 화면 말 `만료 7일 전`과 `끝난 지 14일 안`의 수다(spec §3). */
const EXPIRING_DAYS = 7;
const EXPIRED_DAYS = 14;

function count(value: Count | null | undefined): number {
  const parsed = Number(value ?? 0);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new TypeError("Database count is invalid");
  return parsed;
}

function identifier(value: Id): bigint {
  const parsed = typeof value === "bigint" ? value : BigInt(value);
  if (parsed <= 0n) throw new TypeError("Database ID must be a positive bigint");
  return parsed;
}

/**
 * 계정마다 마지막 기간 줄의 끝·만료일(KST 끝 날 − 1)·지금 기간이 살아 있는지·지금 끝을 `환불` 해지가 만들었는지다.
 * 해지는 그 끝을 만든 이벤트(`next_ends_at`이 마지막 끝과 같음)만 센다 — 환불 뒤 다시 연장해 끝이 바뀌면 옛 환불은 더 맞지 않는다(spec §3 기간 줄).
 * 이용권이 있는 체험 계정은 고객이 아니라 여기서 뺀다(ADR 0159).
 */
function standingCte(window: PassTaskWindow): SQL {
  const now = sql`${window.now.toString()}::timestamptz`;
  return sql`
    with period as (
      select pass.workspace_id, pass.starts_at, pass.ends_at
        from app.account_pass pass
       where pass.canceled_at is null and pass.starts_at < pass.ends_at and ${isCustomerWorkspace(sql`pass.workspace_id`)}
    ),
    last_end as (
      select workspace_id, max(ends_at) as ends_at from period group by workspace_id
    ),
    standing as (
      select last_end.workspace_id,
             last_end.ends_at,
             (last_end.ends_at at time zone 'Asia/Seoul')::date - 1 as expires_on,
             exists (
               select 1 from period
                where period.workspace_id = last_end.workspace_id and period.starts_at <= ${now} and ${now} < period.ends_at
             ) as active,
             exists (
               select 1 from app.account_pass_event event
                where event.workspace_id = last_end.workspace_id
                  and event.kind = 'terminated'
                  and event.reason = 'refund'
                  and event.next_ends_at = last_end.ends_at
             ) as refunded
        from last_end
    )`;
}

function expiringCondition(window: PassTaskWindow): SQL {
  return sql`standing.active and not standing.refunded
    and standing.expires_on <= ${window.today.add({ days: EXPIRING_DAYS }).toString()}::date`;
}

function expiredCondition(window: PassTaskWindow): SQL {
  return sql`not standing.active and not standing.refunded
    and standing.expires_on >= ${window.today.subtract({ days: EXPIRED_DAYS }).toString()}::date
    and standing.expires_on < ${window.today.toString()}::date`;
}

export class DrizzlePassTaskReader implements PassTaskReader {
  constructor(private readonly database: SeatAssignmentDatabase) {}

  expiring(window: PassTaskWindow, page: OperatorTaskPage): Promise<OperatorTaskSlice<PassTaskRow>> {
    return this.slice(window, expiringCondition(window), page);
  }

  expired(window: PassTaskWindow, page: OperatorTaskPage): Promise<OperatorTaskSlice<PassTaskRow>> {
    return this.slice(window, expiredCondition(window), page);
  }

  async standing(window: PassTaskWindow): Promise<PassStandingRecord> {
    const found = rows<{ workspace_id: Id; active: boolean; recently_ended: boolean; ends_at_text: string }>(await this.database.execute(sql`
      ${standingCte(window)}
      select workspace_id, active, (${expiredCondition(window)}) as recently_ended, ${utc(sql`ends_at`)} as ends_at_text
        from standing
       where active or (${expiredCondition(window)})
       order by workspace_id
    `));
    return {
      active: found.filter((row) => row.active).map((row) => identifier(row.workspace_id)),
      recentlyEnded: found.filter((row) => row.recently_ended).map((row) => identifier(row.workspace_id)),
      endsAt: new Map(found.map((row) => [identifier(row.workspace_id), instantOf(row.ends_at_text)])),
    };
  }

  private async slice(window: PassTaskWindow, condition: SQL, page: OperatorTaskPage): Promise<OperatorTaskSlice<PassTaskRow>> {
    const [total] = rows<{ total: Count }>(await this.database.execute(sql`
      ${standingCte(window)} select count(*) as total from standing where ${condition}
    `));
    // 만료 7일 전은 가까운 끝이, 만료됨은 오래 끝난 것이 먼저다 — 둘 다 만료일 이른 순이다.
    const found = rows<{ workspace_id: Id; ends_at_text: string }>(await this.database.execute(sql`
      ${standingCte(window)}
      select workspace_id, ${utc(sql`ends_at`)} as ends_at_text
        from standing
       where ${condition}
       order by ends_at, workspace_id
      offset ${page.offset}
       limit ${page.limit}
    `));
    return {
      count: count(total?.total),
      rows: found.map((row) => ({ workspaceId: identifier(row.workspace_id), endsAt: instantOf(row.ends_at_text) })),
    };
  }
}

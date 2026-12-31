/**
 * @module 책임: 사업자번호의 묶음을 정할 사실을 `app.registered_business`·`app.business_number_link`·`app.account_pass`의 조회 한 번으로 읽는다(ADR 0148 결정 4).
 */
import { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { notProbeWorkspace } from "../../../../../../platform/database/not-probe-workspace";
import { textArrayLiteral } from "../../../../../../platform/database/sql-values";
import { transactionDatabase, type TransactionHandle } from "../../../../../../platform/database/unit-of-work";
import type { AuctionReadDatabase } from "../../../../infrastructure/drizzle/drizzle-auction-reader";
import { bigintValue } from "../../../../infrastructure/drizzle/postgres-row-values";
import type { NumberGroupReader } from "../../application/number-group-reader";
import type { NumberGroupFacts, NumberRegistration } from "../../domain/number-group";

/** 번호와 등록 기록의 짝마다 한 줄이다. 등록 기록이 없는 번호는 등록 열이 null인 한 줄이다. */
export type NumberFactRow = Readonly<{
  business_number: string;
  decided_workspace_id: string | null;
  registered_business_id: string | null;
  workspace_id: string;
  registered_at: string;
  active: boolean;
  account_has_pass: boolean;
}>;

// 시각을 UTC 글자로 좁혀 받는다. driver의 시간 표현을 다룰 수 있는 파일은 `drizzle-auction-reader.ts` 하나다(AGENTS 17).
export const UTC_INSTANT_FORMAT = 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"';

export class DrizzleNumberGroupReader implements NumberGroupReader {
  async readFacts(
    transaction: TransactionHandle,
    query: Parameters<NumberGroupReader["readFacts"]>[1],
  ): Promise<ReadonlyMap<string, NumberGroupFacts>> {
    if (query.businessNumbers.length === 0) return new Map();
    const result = await (transactionDatabase(transaction) as AuctionReadDatabase).execute(numberGroupFactsQuery(query));
    return numberGroupFactsOf(Array.isArray(result) ? result as NumberFactRow[] : []);
  }
}

/** 번호마다 줄을 모은다. 번호표도 같은 줄을 읽어 이것으로 모은다. */
export function numberGroupFactsOf(rows: readonly NumberFactRow[]): ReadonlyMap<string, NumberGroupFacts> {
  const facts = new Map<string, { decidedWorkspaceId: bigint | null; registrations: NumberRegistration[] }>();
  for (const row of rows) {
    const entry = facts.get(row.business_number) ?? {
      decidedWorkspaceId: row.decided_workspace_id === null ? null : bigintValue(row.decided_workspace_id),
      registrations: [],
    };
    if (row.registered_business_id !== null) {
      entry.registrations.push({
        registeredBusinessId: bigintValue(row.registered_business_id),
        workspaceId: bigintValue(row.workspace_id),
        registeredAt: Temporal.Instant.from(row.registered_at),
        active: row.active,
        accountHasPass: row.account_has_pass,
      });
    }
    facts.set(row.business_number, entry);
  }
  return facts;
}

/**
 * 번호의 지금 결정, 곧 취소하지 않은 가장 나중 줄을 고르는 부분 질의다. 운영자의 번호 묶기도 이것으로 지금 결정을 읽는다. 둘이 다르게 고르면 운영자가 본
 * 결정과 실제 묶음이 어긋난다.
 */
export function currentNumberLinkQuery(businessNumber: SQL): SQL {
  return sql`
    select link.*
      from app.business_number_link link
     where link.business_number = ${businessNumber} and link.cancelled_at is null
     order by link.business_number_link_id desc
     limit 1`;
}

/**
 * 등록 줄(`registration`)에서 묶음을 정하는 열이다. 이용권은 계정 이용권 판정(`holdsActivePass`)과 같은 반열림 `[시작, 끝)`이고 취소한 줄은 세지 않는다.
 * 그 판정이 이용권 없이 통과시키는 점검 계정은 이 열을 읽는 조회가 뺀다(ADR 0151).
 * 번호표도 이 열로 묶음을 정한다. 둘이 다르면 운영자 화면이 말하는 묶음과 실제로 값을 나누는 묶음이 어긋난다.
 */
export function registrationFactColumns(at: Temporal.Instant): SQL {
  const instant = sql`${at.toString()}::timestamptz`;
  return sql`
           registration.registered_business_id::text as registered_business_id,
           registration.workspace_id::text as workspace_id,
           to_char(registration.registered_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as registered_at,
           registration.revoked_at is null as active,
           exists (
             select 1 from app.account_pass pass
              where pass.workspace_id = registration.workspace_id and pass.canceled_at is null
                and pass.starts_at <= ${instant} and pass.ends_at > ${instant}
           ) as account_has_pass`;
}

/**
 * 번호는 등록 표와 결정 표의 열과 같은 `char(10)`으로 견준다. 뺀 등록(`revoked_at`)도 읽는다 — 다시 등록하면 새 줄이 생기므로 처음 등록한 시각은
 * 뺀 줄에만 남아 있다. 점검 계정의 등록은 읽지 않는다. 고객이 아니라서 묶음에 들지 않고, 운영자가 번호를 묶을 후보도 아니다.
 */
export function numberGroupFactsQuery(query: Parameters<NumberGroupReader["readFacts"]>[1]): SQL {
  return sql`
    select asked.business_number,
           decision.workspace_id::text as decided_workspace_id,
           ${registrationFactColumns(query.at)}
      from unnest(${textArrayLiteral([...new Set(query.businessNumbers)])}::char(10)[]) as asked(business_number)
      left join lateral (${currentNumberLinkQuery(sql`asked.business_number`)}) decision on true
      left join app.registered_business registration
        on registration.business_number = asked.business_number and ${notProbeWorkspace(sql`registration.workspace_id`)}
     order by registration.registered_at, registration.registered_business_id`;
}

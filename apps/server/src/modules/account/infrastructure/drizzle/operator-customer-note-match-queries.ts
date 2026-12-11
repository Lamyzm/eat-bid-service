/**
 * @module 책임: 고객 목록 검색어가 연락 기록 글로만 걸린 고객과 걸린 가장 최근 기록 한 줄을 PostgreSQL에서 읽는다(admin-ia spec §1.1, #695).
 *
 * 목록과 같은 고객 집합(`customerCte`)과 같은 검색 칸(`otherFieldMatch`)을 써서, 목록에 나온 줄 가운데 다른 칸으로는 걸리지 않은 줄만 고른다.
 * 검색 정의를 이 파일에 다시 쓰면 목록과 조각이 서로 다른 고객을 가리킬 수 있다.
 */
import { sql } from "drizzle-orm";

import type { OperatorCustomerFilter, OperatorCustomerNoteMatchRow } from "../../application/operator-customer-reader";
import type { OperatorNoteChannelRecord } from "../../application/operator-notes";
import { UTC_INSTANT_FORMAT, identifier, instantOf, rows, type AccountDatabase } from "./account-sql";
import { contains, customerCte, otherFieldMatch } from "./operator-customer-queries";

type MatchRowShape = Readonly<{
  workspace_id: string | bigint;
  note_id: string | bigint;
  channel: OperatorNoteChannelRecord;
  body: string;
  written_at: string;
}>;

/** 검색어가 없으면 빈 목록이다. 줄은 걸린 기록이 최근인 고객부터이고 `filter.limit`에서 자른다. */
export async function findCustomerNoteMatches(
  database: AccountDatabase,
  filter: OperatorCustomerFilter,
): Promise<readonly OperatorCustomerNoteMatchRow[]> {
  const query = filter.query;
  if (query === null) return [];
  // `scoped`를 `customer`로 불러 목록 검색 조건을 같은 열 이름으로 읽는다. 숨긴 글은 목록 검색과 같이 보지 않는다.
  const found = rows<MatchRowShape>(await database.execute(sql`
    ${customerCte(filter)}
    select customer.workspace_id, note.operator_note_id as note_id, note.channel, note.body,
           to_char(note.written_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as written_at
      from scoped customer
      join lateral (
        select candidate.operator_note_id, candidate.channel, candidate.body, candidate.written_at
          from app.operator_note candidate
         where candidate.workspace_id = customer.workspace_id
           and candidate.retracted_at is null
           and ${contains(sql`candidate.body`, query.text)}
         order by candidate.operator_note_id desc
         limit 1
      ) note on true
     where not ${otherFieldMatch(query)}
     order by note.operator_note_id desc
     limit ${filter.limit}
  `));
  return found.map((row) => ({
    workspaceId: identifier(row.workspace_id),
    noteId: identifier(row.note_id),
    channel: row.channel,
    body: row.body,
    writtenAt: instantOf(row.written_at),
  }));
}

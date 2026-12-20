/**
 * @module 책임: 결과 '확인함' 커서의 읽기·앞으로 옮기기 port를 `app.result_seen_cursor` SQL에 잇는 adapter와 그 SQL을 소유한다.
 */
import type { Temporal } from "@eatbid/domain";
import { sql } from "drizzle-orm";

import type {
  AdvanceResultSeenCursorInput,
  ResultSeenCursorKey,
  ResultSeenCursorReader,
  ResultSeenCursorRecord,
  ResultSeenCursorStore,
} from "../../application/result-seen-cursor-repository";
import { UTC_INSTANT_FORMAT, instantOf, rows, type AccountDatabase } from "./account-sql";

type CursorRow = Readonly<{ seen_through: string; updated_at: string }>;

const timestampOf = (instant: Temporal.Instant) => sql`${instant.toString()}::timestamptz`;

function toRecord(row: CursorRow): ResultSeenCursorRecord {
  return { seenThrough: instantOf(row.seen_through), updatedAt: instantOf(row.updated_at) };
}

export class DrizzleResultSeenCursorStore implements ResultSeenCursorReader, ResultSeenCursorStore {
  constructor(private readonly database: AccountDatabase) {}

  async readCursor(key: ResultSeenCursorKey): Promise<ResultSeenCursorRecord | null> {
    const row = rows<CursorRow>(await this.database.execute(sql`
      select to_char(stored.seen_through at time zone 'UTC', ${UTC_INSTANT_FORMAT}) as seen_through,
             to_char(stored.updated_at at time zone 'UTC', ${UTC_INSTANT_FORMAT}) as updated_at
        from app.result_seen_cursor stored
       where stored.workspace_id = ${key.workspaceId}::bigint
         and stored.principal_id = ${key.principalId}::bigint
    `))[0];
    return row === undefined ? null : toRecord(row);
  }

  /**
   * 앞으로 옮기기는 upsert 한 문장의 `where`가 판정한다. 읽고 비교한 뒤 쓰면 같은 쌍의 두 요청이 같은 옛 값을 읽고 서로를 덮어 더 이른
   * 시각이 남을 수 있다. `on conflict`는 충돌한 줄을 잠그고 최신 값으로 `where`를 다시 보므로 늦게 온 쪽이 더 이른 시각이면 아무것도
   * 바꾸지 않는다.
   *
   * 바뀌지 않은 경우 `returning`이 비므로 저장된 줄을 다시 읽는다. 같은 문장 안의 CTE로 읽지 않는 까닭은 그 읽기가 문장 시작의
   * 스냅샷을 써서, 방금 경쟁에서 이긴 다른 요청의 줄을 보지 못하기 때문이다. 다음 문장은 새 스냅샷이라 그 줄을 본다.
   */
  async advanceCursor(input: AdvanceResultSeenCursorInput): Promise<ResultSeenCursorRecord> {
    const advanced = rows<CursorRow>(await this.database.execute(sql`
      insert into app.result_seen_cursor as stored (workspace_id, principal_id, seen_through, updated_at)
      values (${input.key.workspaceId}::bigint, ${input.key.principalId}::bigint,
              ${timestampOf(input.seenThrough)}, ${timestampOf(input.now)})
      on conflict (workspace_id, principal_id) do update
        set seen_through = excluded.seen_through,
            updated_at = excluded.updated_at
        where stored.seen_through < excluded.seen_through
      returning to_char(stored.seen_through at time zone 'UTC', ${UTC_INSTANT_FORMAT}) as seen_through,
                to_char(stored.updated_at at time zone 'UTC', ${UTC_INSTANT_FORMAT}) as updated_at
    `))[0];
    if (advanced !== undefined) return toRecord(advanced);

    const stored = await this.readCursor(input.key);
    // 충돌이 났다면 줄이 있다. 커서는 membership과 함께만 지워지므로, 없다면 그 사이 구성원에서 빠진 것이라 결함으로 올린다.
    if (stored === null) throw new TypeError("Result seen cursor disappeared after a conflicting upsert");
    return stored;
  }
}

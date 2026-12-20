// docker PostgreSQL이 필요한 통합 테스트이며 `filter-combinations.integration.test.ts`와 같은 공용 harness·관행을 따른다.
// 커밋된 migration을 빈 DB에 두 번 적용하고 배포되는 권한 파일을 그대로 실행한 뒤, 서버 역할(`eatbid_api`)로 커서를 쓴다.
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { Temporal } from "@eatbid/domain";

import type { ResultSeenCursorKey } from "../modules/account/application/result-seen-cursor-repository";
import type { AccountDatabase } from "../modules/account/infrastructure/drizzle/account-sql";
import { DrizzleResultSeenCursorStore } from "../modules/account/infrastructure/drizzle/drizzle-result-seen-cursor-store";
import { createDatabaseReadiness } from "../platform/database/database-readiness";
import { disposableDatabase, expectDenied, type TestSql } from "../../fixtures/disposable-database.fixture";

/**
 * 시나리오: 사람 1은 workspace 1의 owner, 사람 2는 workspace 2의 owner이면서 workspace 1의 member다. 사람 1은 workspace 2에 속하지 않는다.
 */
const seed = `
  insert into app.principal (principal_id) overriding system value values (1), (2);
  insert into app.workspace (workspace_id, name) overriding system value values (1, '첫 워크스페이스'), (2, '둘째 워크스페이스');
  insert into app.workspace_membership (workspace_id, principal_id, role)
  values (1, 1, 'owner'), (2, 2, 'owner'), (1, 2, 'member');
`;

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({
  task: "result-seen-cursor",
  // 다시 적용해도 아무것도 바꾸지 않아야 배포 Job 재시도가 안전하다.
  migrationApplyCount: 2,
  seed: async (owner) => { await owner.unsafe(seed); },
});

const at = (text: string) => Temporal.Instant.from(text);
const NOW = at("2026-12-20T03:30:00Z");
const firstOwner: ResultSeenCursorKey = { workspaceId: 1n, principalId: 1n };
const memberOfFirst: ResultSeenCursorKey = { workspaceId: 1n, principalId: 2n };
const ownerOfSecond: ResultSeenCursorKey = { workspaceId: 2n, principalId: 2n };

async function cursorRows(owner: TestSql): Promise<object[]> {
  return owner.unsafe(`
    select workspace_id::text, principal_id::text,
           to_char(seen_through at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US') as seen_through
      from app.result_seen_cursor
     order by workspace_id, principal_id
  `);
}

/** 문장 수를 세는 감싸개다. write 등급(ADR 0125)의 SQL 수 상한 안인지 요청 하나 단위로 본다. */
function countingDatabase(database: AccountDatabase): { readonly database: AccountDatabase; count: () => number } {
  let statements = 0;
  const wrapped: AccountDatabase = {
    execute: (query) => {
      statements += 1;
      return database.execute(query);
    },
    transaction: (work) => database.transaction(work),
  };
  return { database: wrapped, count: () => statements };
}

describe("결과 확인 커서 PostgreSQL 경계", () => {
  test("빈 DB에 두 번 적용한 migration 뒤 서버 역할이 새 표를 읽고 쓰며 readiness가 새 표 권한까지 본다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const readiness = createDatabaseReadiness(drizzle({ client: api }));
      expect(await readiness.isReady()).toBe(true);

      const privileges = await owner.unsafe(`
        select has_table_privilege('eatbid_api', 'app.result_seen_cursor', 'SELECT') as can_select,
               has_table_privilege('eatbid_api', 'app.result_seen_cursor', 'INSERT') as can_insert,
               has_table_privilege('eatbid_api', 'app.result_seen_cursor', 'UPDATE') as can_update,
               has_table_privilege('eatbid_api', 'app.result_seen_cursor', 'DELETE') as can_delete,
               has_table_privilege('eatbid_api', 'app.result_seen_cursor', 'TRUNCATE') as can_truncate
      `);
      expect(privileges).toEqual<object[]>([{ can_select: true, can_insert: true, can_update: true, can_delete: true, can_truncate: false }]);
      await expectDenied("API 역할의 새 표 TRUNCATE", () => api`truncate app.result_seen_cursor`);

      // 권한 하나가 빠지면 서버가 준비 아님이 된다. 표만 만들고 권한을 빠뜨린 배포가 운영 요청에서 처음 터지지 않게 한다.
      await owner`revoke delete on app.result_seen_cursor from eatbid_api`;
      expect(await readiness.isReady()).toBe(false);
      await owner`grant delete on app.result_seen_cursor to eatbid_api`;
      expect(await readiness.isReady()).toBe(true);

      const store = new DrizzleResultSeenCursorStore(drizzle({ client: api }));
      expect(await store.readCursor(firstOwner)).toBeNull();
      const saved = await store.advanceCursor({ key: firstOwner, seenThrough: at("2026-12-20T03:21:00.123456Z"), now: NOW });
      expect(saved.seenThrough.toString()).toBe("2026-12-20T03:21:00.123456Z");
      expect(saved.updatedAt.equals(NOW)).toBe(true);
      expect((await store.readCursor(firstOwner))?.seenThrough.toString()).toBe("2026-12-20T03:21:00.123456Z");
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("커서는 뒤로 가지 않고 같은 쌍이 동시에 보내도 한 줄에 가장 늦은 시각이 남는다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const counted = countingDatabase(drizzle({ client: api }));
      const store = new DrizzleResultSeenCursorStore(counted.database);

      await store.advanceCursor({ key: firstOwner, seenThrough: at("2026-12-20T03:00:00Z"), now: NOW });
      expect(counted.count()).toBe(1);

      // 더 이른 시각은 커서도 바뀐 시각도 바꾸지 않고 저장된 커서를 돌려준다. 그때만 문장이 하나 더 나간다.
      const later = at("2026-12-20T03:40:00Z");
      const earlier = await store.advanceCursor({ key: firstOwner, seenThrough: at("2026-12-20T02:00:00Z"), now: later });
      expect(earlier.seenThrough.toString()).toBe("2026-12-20T03:00:00Z");
      expect(earlier.updatedAt.equals(NOW)).toBe(true);
      expect(counted.count()).toBe(3);

      const minutes = Array.from({ length: 12 }, (_, index) => (index * 7) % 12);
      await Promise.all(minutes.map((minute) => new DrizzleResultSeenCursorStore(drizzle({ client: api })).advanceCursor({
        key: memberOfFirst,
        seenThrough: at(`2026-12-20T03:${String(10 + minute).padStart(2, "0")}:00Z`),
        now: NOW,
      })));

      expect(await cursorRows(owner)).toEqual([
        { workspace_id: "1", principal_id: "1", seen_through: "2026-12-20T03:00:00.000000" },
        { workspace_id: "1", principal_id: "2", seen_through: "2026-12-20T03:21:00.000000" },
      ]);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("workspace의 사람마다 따로 남고 속하지 않은 workspace의 쌍은 저장되지 않는다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const store = new DrizzleResultSeenCursorStore(drizzle({ client: api }));

      await store.advanceCursor({ key: firstOwner, seenThrough: at("2026-12-20T01:00:00Z"), now: NOW });
      await store.advanceCursor({ key: memberOfFirst, seenThrough: at("2026-12-20T02:00:00Z"), now: NOW });
      await store.advanceCursor({ key: ownerOfSecond, seenThrough: at("2026-12-20T03:00:00Z"), now: NOW });

      // 같은 workspace의 다른 구성원이 확인해도 내 커서는 그대로이고, 같은 사람이라도 다른 workspace의 커서는 따로다.
      expect((await store.readCursor(firstOwner))?.seenThrough.toString()).toBe("2026-12-20T01:00:00Z");
      expect((await store.readCursor(memberOfFirst))?.seenThrough.toString()).toBe("2026-12-20T02:00:00Z");
      expect((await store.readCursor(ownerOfSecond))?.seenThrough.toString()).toBe("2026-12-20T03:00:00Z");

      await expectDenied("구성원이 아닌 workspace의 커서", () => store.advanceCursor({
        key: { workspaceId: 2n, principalId: 1n },
        seenThrough: at("2026-12-20T03:00:00Z"),
        now: NOW,
      }));
      expect(await store.readCursor({ workspaceId: 2n, principalId: 1n })).toBeNull();
      expect((await cursorRows(owner)).length).toBe(3);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("구성원이 workspace에서 빠지면 그 사람의 커서도 함께 지워진다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const store = new DrizzleResultSeenCursorStore(drizzle({ client: api }));
      await store.advanceCursor({ key: memberOfFirst, seenThrough: at("2026-12-20T02:00:00Z"), now: NOW });
      await store.advanceCursor({ key: ownerOfSecond, seenThrough: at("2026-12-20T03:00:00Z"), now: NOW });

      await api`delete from app.workspace_membership where workspace_id = 1 and principal_id = 2`;

      expect(await store.readCursor(memberOfFirst)).toBeNull();
      expect((await store.readCursor(ownerOfSecond))?.seenThrough.toString()).toBe("2026-12-20T03:00:00Z");
      expect(await cursorRows(owner)).toEqual([
        { workspace_id: "2", principal_id: "2", seen_through: "2026-12-20T03:00:00.000000" },
      ]);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);
});

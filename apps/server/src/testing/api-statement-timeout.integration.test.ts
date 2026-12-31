import { afterAll, describe, expect, test } from "bun:test";
import { sql } from "drizzle-orm";

import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { createManagedDatabase, type Database } from "../platform/database/managed-database";

const timeoutDatabase = disposableDatabase({
  task: "api-statement-timeout-337",
  migrationApplyCount: 1,
  seed: async () => {},
});

afterAll(async () => {
  await timeoutDatabase.expectOwnedContainersCleanedUp();
});

describe("API DB 연결 질의 시간 제한(#337)", () => {
  test("API 역할로 연 연결은 statement_timeout 16초를 갖는다", async () => {
    await timeoutDatabase.withDatabase(async ({ apiUrl }) => {
      const managed = createManagedDatabase(apiUrl);
      try {
        const [row] = await managed.client`show statement_timeout`;
        expect(row?.statement_timeout).toBe("16s");
      } finally {
        await managed.onApplicationShutdown();
      }
    });
  }, 180_000);

  test("제한을 넘는 질의는 조용히 기다리지 않고 취소 오류(57014)로 끝난다", async () => {
    await timeoutDatabase.withDatabase(async ({ apiUrl }) => {
      const managed = createManagedDatabase(apiUrl);
      try {
        // 16초를 실제로 기다리지 않고, 같은 연결 설정이 PostgreSQL 취소 경로로 끝나는지만 짧은 한도로 확인한다.
        const outcome = await managed.client
          .begin(async (tx) => {
            await tx`set local statement_timeout = '100ms'`;
            await tx`select pg_sleep(1)`;
          })
          .then(
            () => "끝남",
            (error: { code?: string }) => error.code ?? "코드 없음",
          );
        expect(outcome).toBe("57014");
      } finally {
        await managed.onApplicationShutdown();
      }
    });
  }, 180_000);
});

describe("읽기 스냅숏(#1586)", () => {
  const mode = sql`select current_setting('transaction_isolation') as isolation, current_setting('transaction_read_only') as read_only`;

  test("격리 수준을 BEGIN에 실어 따로 묻는 문장 없이 repeatable read·read only로 열고, 다른 트랜잭션은 바꾸지 않는다", async () => {
    await timeoutDatabase.withDatabase(async ({ apiUrl }) => {
      const sent: string[] = [];
      const managed = createManagedDatabase(apiUrl, { onStatement: ({ text }) => sent.push(text) });
      try {
        const inSnapshot = await managed.readSnapshot(async (snapshot) => await (snapshot as Database).execute(mode));
        expect([...inSnapshot]).toEqual([{ isolation: "repeatable read", read_only: "on" }]);
        expect(sent).toHaveLength(1);
        const inWrite = await managed.database.transaction((transaction) => transaction.execute(mode));
        expect([...inWrite]).toEqual([{ isolation: "read committed", read_only: "off" }]);
      } finally {
        await managed.onApplicationShutdown();
      }
    });
  }, 180_000);

  test("스냅숏을 연 뒤에 커밋된 변경은 보이지 않고, 쓰기는 거절된다(25006)", async () => {
    await timeoutDatabase.withDatabase(async ({ apiUrl, owner }) => {
      const managed = createManagedDatabase(apiUrl);
      const workspaces = sql`select count(*)::int as count from app.workspace`;
      try {
        const counts = await managed.readSnapshot(async (snapshot) => {
          const before = await (snapshot as Database).execute(workspaces);
          await owner`insert into app.workspace (name) values ('가상 계정')`;
          const after = await (snapshot as Database).execute(workspaces);
          return [before[0]?.count, after[0]?.count];
        });
        expect(counts).toEqual([0, 0]);
        expect((await managed.database.execute(workspaces))[0]?.count).toBe(1);
        const written = await managed
          .readSnapshot((snapshot) => (snapshot as Database).execute(sql`insert into app.workspace (name) values ('가상 계정')`))
          .then(() => "저장됨", (error: { cause?: { code?: string } }) => error.cause?.code ?? "코드 없음");
        expect(written).toBe("25006");
      } finally {
        await managed.onApplicationShutdown();
      }
    });
  }, 180_000);
});

describe("API DB 연결 JIT(#1362)", () => {
  test("API 역할로 연 연결은 JIT를 끄고, DB 기본값과 다른 역할의 연결은 켜 둔다", async () => {
    await timeoutDatabase.withDatabase(async ({ apiUrl, api, owner }) => {
      const managed = createManagedDatabase(apiUrl);
      try {
        const [row] = await managed.client`show jit`;
        expect(row?.jit).toBe("off");
        // 같은 역할의 다른 연결과 owner 연결이 켜져 있어야, 역할이나 DB 설정이 아니라 이 연결이 끈 것임이 드러난다.
        const [other] = await api`show jit`;
        const [defaults] = await owner`show jit`;
        expect([other?.jit, defaults?.jit]).toEqual(["on", "on"]);
      } finally {
        await managed.onApplicationShutdown();
      }
    });
  }, 180_000);
});

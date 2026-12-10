import { afterAll, describe, expect, test } from "bun:test";

import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { createManagedDatabase } from "../platform/database/managed-database";
import { isTransientDatabaseFailure } from "../platform/database/postgres-failure";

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

  test("API 연결은 쉬는 트랜잭션을 16초, 잠금 대기를 5초에 끊는다(#571)", async () => {
    await timeoutDatabase.withDatabase(async ({ apiUrl }) => {
      const managed = createManagedDatabase(apiUrl);
      try {
        const [row] = await managed.client`
          select current_setting('idle_in_transaction_session_timeout') as idle,
                 current_setting('lock_timeout') as lock`;
        expect(row).toEqual({ idle: "16s", lock: "5s" });
      } finally {
        await managed.onApplicationShutdown();
      }
    });
  }, 180_000);

  test("트랜잭션을 연 채 쉬는 연결은 PostgreSQL이 끊어 다음 질의가 그 안에서 조용히 성공하지 않는다(#571)", async () => {
    await timeoutDatabase.withDatabase(async ({ apiUrl }) => {
      const managed = createManagedDatabase(apiUrl);
      try {
        // 16초를 기다리지 않고 같은 설정이 연결을 끝내는지만 짧은 한도로 확인한다.
        const outcome = await managed.client
          .begin(async (tx) => {
            await tx`set local idle_in_transaction_session_timeout = '100ms'`;
            await Bun.sleep(600);
            await tx`select 1`;
          })
          .then(
            () => "끝남",
            (error: unknown) => error,
          );
        expect(outcome).not.toBe("끝남");
        // driver가 어떤 꼴(25P03·연결 끊김)로 넘기든 결함 500이 아니라 다시 하면 될 실패(503)로 분류돼야 한다.
        expect(isTransientDatabaseFailure(outcome)).toBe(true);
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

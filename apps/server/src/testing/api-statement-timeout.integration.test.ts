import { afterAll, describe, expect, test } from "bun:test";

import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { createManagedDatabase } from "../platform/database/managed-database";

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

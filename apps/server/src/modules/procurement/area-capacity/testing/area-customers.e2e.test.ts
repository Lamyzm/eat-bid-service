// docker 없이 Nest ingress만 세우고 지역별 고객 사업장 보기의 guard, 없는 고객, 입력 검증, 장애 응답을 실제 HTTP로 확인한다. DB는 닿지 않는 주소다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { operatorAreaCustomerV1Operations } from "@eatbid/contracts";

import { signedInSessionAuthenticator } from "../../../../../fixtures/session-authenticator.fixture";
import { createApp } from "../../../../bootstrap/create-app";
import { parseEnvironment } from "../../../../platform/config/environment";
import type { AccountRepository } from "../../../account/application/account-repository";
import type { OperatorTaskReader } from "../../../account/application/operator-task-reader";

const accountRepository = {
  findPrincipalBySubject: async () => ({ principalId: 11n, workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" as const } }),
} as unknown as AccountRepository;

/** 고객 4만 있다. */
const operatorTaskReader = {
  describeCustomers: async (ids: readonly bigint[]) => new Map(ids.filter((id) => id === 4n).map((id) => [
    id, { name: { kind: "unnamed" as const }, lastContact: null },
  ])),
} as unknown as OperatorTaskReader;

async function withServer(granted: boolean, run: (server: Server) => Promise<void>): Promise<void> {
  const runtime = await createApp({
    environment: parseEnvironment({ NODE_ENV: "test", PORT: "0", DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test" }),
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    accountRepository,
    operatorTaskReader,
    operatorGrantReader: { hasActiveGrant: async () => granted },
    sessionAuthenticator: signedInSessionAuthenticator,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server);
  } finally {
    await runtime.shutdown();
  }
}

const list = operatorAreaCustomerV1Operations.listOperatorAreaCustomers.buildPath({ path: undefined });
const counts = (workspaceId: string) =>
  operatorAreaCustomerV1Operations.getOperatorCustomerAreaCounts.buildPath({ path: { workspaceId } });

describe("운영자 지역별 고객 사업장 HTTP 경계", () => {
  test("계약이 정한 경로에 서고, 운영자 권한이 없으면 둘 다 403이다", async () => {
    expect([list, counts("4")]).toEqual(["/api/v1/operator/area-customers", "/api/v1/operator/customers/4/area-counts"]);
    await withServer(false, async (server) => {
      for (const path of [list, counts("4")]) expect((await request(server).get(path)).status).toBe(403);
    });
  });

  test("없는 고객은 404, 숫자가 아닌 고객 번호는 400이고, DB에 닿지 못하면 0곳이 아니라 503이다", async () => {
    await withServer(true, async (server) => {
      const status = async (path: string) => (await request(server).get(path)).status;
      expect(await status(counts("9"))).toBe(404);
      expect(await status("/api/v1/operator/customers/four/area-counts")).toBe(400);
      expect(await status(counts("4"))).toBe(503);
      expect(await status(list)).toBe(503);
    });
  });
});

// docker 없이 Nest ingress만 세우고 업체 값 비교의 guard, 입력 검증, 장애 응답을 실제 HTTP로 확인한다. DB는 닿지 않는 주소다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { operatorFirmValueComparisonV1Operations } from "@eatbid/contracts";

import { signedInSessionAuthenticator } from "../../../../../fixtures/session-authenticator.fixture";
import { createApp } from "../../../../bootstrap/create-app";
import { parseEnvironment } from "../../../../platform/config/environment";
import type { AccountRepository } from "../../application/account-repository";

const accountRepository = {
  findPrincipalBySubject: async () => ({ principalId: 11n, workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" as const } }),
} as unknown as AccountRepository;

async function withServer(granted: boolean, run: (server: Server) => Promise<void>): Promise<void> {
  const runtime = await createApp({
    environment: parseEnvironment({ NODE_ENV: "test", PORT: "0", DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test" }),
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    accountRepository,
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

const list = operatorFirmValueComparisonV1Operations.getOperatorFirmValueComparisons.buildPath({ path: undefined });
const one = operatorFirmValueComparisonV1Operations.getOperatorFirmValueComparison.buildPath({ path: { supplierPartyId: "42" } });

describe("업체 값 비교 HTTP 경계", () => {
  test("운영자 권한이 없으면 목록과 업체 하나가 모두 403이다", async () => {
    await withServer(false, async (server) => {
      expect((await request(server).get(list)).status).toBe(403);
      expect((await request(server).get(one)).status).toBe(403);
    });
  });

  test("업체 번호가 숫자가 아니면 400이고, DB에 닿지 못하면 발행 없음이 아니라 503이다", async () => {
    await withServer(true, async (server) => {
      expect((await request(server).get(one.replace("42", "abc"))).status).toBe(400);
      expect((await request(server).get(list)).status).toBe(503);
      expect((await request(server).get(one)).status).toBe(503);
    });
  });
});

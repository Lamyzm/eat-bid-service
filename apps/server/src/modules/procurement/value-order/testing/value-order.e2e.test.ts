// docker 없이 Nest ingress만 세우고 값 배정 순서의 운영자 guard와 입력 검증을 실제 HTTP로 확인한다. DB는 닿지 않는 주소다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { operatorValueOrderV1Operations } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";

import { signedInSessionAuthenticator } from "../../../../../fixtures/session-authenticator.fixture";
import { createApp } from "../../../../bootstrap/create-app";
import { parseEnvironment } from "../../../../platform/config/environment";
import type { AccountRepository } from "../../../account/application/account-repository";

const accountRepository = {
  findPrincipalBySubject: async () => ({ principalId: 11n, workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" as const } }),
} as unknown as AccountRepository;

async function withServer(granted: boolean, run: (server: Server) => Promise<void>): Promise<void> {
  const runtime = await createApp({
    environment: parseEnvironment({ NODE_ENV: "test", PORT: "0", DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test" }),
    clock: fixedClock(Temporal.Instant.from("2026-12-05T03:00:00Z")),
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

const board = operatorValueOrderV1Operations.getOperatorValueOrderBoard.buildPath({ path: undefined, query: {} });
const notices = operatorValueOrderV1Operations.listOperatorValueOrderNotices.buildPath({ path: undefined, query: {} });

describe("값 배정 순서 HTTP 경계", () => {
  test("로그인했어도 운영자 권한이 없으면 집계와 목록 모두 403이다", async () => {
    await withServer(false, async (server) => {
      for (const path of [board, notices]) expect((await request(server).get(path)).status).toBe(403);
    });
  });

  test("운영자의 틀린 달과 상한을 넘는 쪽은 400이고, DB에 닿지 못하면 빈 결과가 아니라 503이다", async () => {
    await withServer(true, async (server) => {
      expect((await request(server).get("/api/v1/operator/value-orders?month=2026-13")).status).toBe(400);
      expect((await request(server).get("/api/v1/operator/value-orders/notices?limit=51")).status).toBe(400);
      expect((await request(server).get(board)).status).toBe(503);
    });
  });
});

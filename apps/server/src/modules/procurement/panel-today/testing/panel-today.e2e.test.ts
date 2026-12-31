// docker 없이 Nest ingress만 세우고 오늘 넣을 공고 operation의 세션 guard·배선·장애 표현을 실제 HTTP로 확인한다(#1556). 고르는 규칙은 use case
// 시험(list-my-panel-today.test.ts)이 본다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import { myPanelTodayV1Operations } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";
import request from "supertest";

import { anonymousSessionAuthenticator, signedInSessionAuthenticator } from "../../../../../fixtures/session-authenticator.fixture";
import { createApp } from "../../../../bootstrap/create-app";
import type { SessionAuthenticator } from "../../../../platform/auth/session-authenticator";
import { parseEnvironment } from "../../../../platform/config/environment";
import type { AccountRepository } from "../../../account/application/account-repository";

const operation = myPanelTodayV1Operations.listMyPanelTodayNotices;
const path = operation.openApiPath;
const accountRepository = {
  findPrincipalBySubject: async () => ({ principalId: 11n, workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" as const } }),
} as unknown as AccountRepository;

async function withServer(session: SessionAuthenticator, run: (server: Server) => Promise<void>): Promise<void> {
  const runtime = await createApp({
    environment: parseEnvironment({ NODE_ENV: "test", PORT: "0", DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test" }),
    clock: fixedClock(Temporal.Instant.from("2026-12-06T05:00:00Z")),
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    accountRepository,
    sessionAuthenticator: session,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server);
  } finally {
    await runtime.shutdown();
  }
}

describe("오늘 넣을 공고 HTTP 경계(#1556)", () => {
  test("세션이 없으면 401이다", async () => {
    await withServer(anonymousSessionAuthenticator, async (server) => {
      expect((await request(server).get(path)).status).toBe(401);
    });
  });

  test("저장소를 읽지 못하면 빈 목록이 아니라 503이고 캐시하지 않는다", async () => {
    await withServer(signedInSessionAuthenticator, async (server) => {
      const response = await request(server).get(path);
      expect(response.status).toBe(503);
      expect(response.headers["content-type"]).toContain("application/problem+json");
      expect(response.headers["cache-control"]).toContain("no-store");
      expect(JSON.stringify(response.body)).not.toContain("127.0.0.1");
    });
  });
});

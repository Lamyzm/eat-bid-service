// docker 없이 Nest ingress만 세우고 패널 공고 기록 operation의 세션 guard·입력 검증·장애 표현을 실제 HTTP로 확인한다(#1389). 상태별 사실은 use case
// 시험(get-my-panel-notice.test.ts)이 본다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import { myPanelNoticeV1Operations } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";
import request from "supertest";

import { anonymousSessionAuthenticator, signedInSessionAuthenticator } from "../../../../../fixtures/session-authenticator.fixture";
import { createApp } from "../../../../bootstrap/create-app";
import type { SessionAuthenticator } from "../../../../platform/auth/session-authenticator";
import { parseEnvironment } from "../../../../platform/config/environment";
import type { AccountRepository } from "../../../account/application/account-repository";

const operation = myPanelNoticeV1Operations.getMyPanelNotice;
const path = operation.buildPath({ path: { businessId: "41" }, query: { bidNo: "E261204-702470-0" } });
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

describe("패널 공고 기록 HTTP 경계(#1389)", () => {
  test("세션이 없으면 401이다", async () => {
    await withServer(anonymousSessionAuthenticator, async (server) => {
      expect((await request(server).get(path)).status).toBe(401);
    });
  });

  test("공고번호 꼴이 다르거나 모르는 query·사업장 id를 보내면 400이다", async () => {
    await withServer(signedInSessionAuthenticator, async (server) => {
      const base = operation.openApiPath.replace("{businessId}", "41");
      for (const wrong of [base, `${base}?bidNo=2797346`, `${path}&include=roster`, path.replace("/41/", "/0/")]) {
        expect((await request(server).get(wrong)).status).toBe(400);
      }
    });
  });

  test("저장소를 읽지 못하면 503 Problem이고 캐시하지 않으며 내부 주소를 흘리지 않는다", async () => {
    await withServer(signedInSessionAuthenticator, async (server) => {
      const response = await request(server).get(path);
      expect(response.status).toBe(503);
      expect(response.headers["content-type"]).toContain("application/problem+json");
      expect(response.headers["cache-control"]).toContain("no-store");
      expect(JSON.stringify(response.body)).not.toContain("127.0.0.1");
    });
  });
});

// docker 없이 Nest ingress만 세우고 통화 글의 guard, 입력 검증, 장애 응답을 실제 HTTP로 확인한다. DB는 닿지 않는 주소다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { operatorCallScriptV1Operations } from "@eatbid/contracts";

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

const path = operatorCallScriptV1Operations.getOperatorCallScript.buildPath({ path: undefined });
const body = { basedOnChangeId: null, script: { steps: [{ title: "첫째", text: "예시 문장" }], replies: [] } };
const put = (server: Server, sent: object) => request(server).put(path).set("Origin", "http://localhost:3000").send(sent);

describe("통화 글 HTTP 경계", () => {
  test("운영자 권한이 없으면 읽기와 쓰기가 모두 403이다", async () => {
    await withServer(false, async (server) => {
      expect((await request(server).get(path)).status).toBe(403);
      expect((await put(server, body)).status).toBe(403);
    });
  });

  test("빈 글과 번호를 밝히지 않은 저장은 400이고, DB에 닿지 못하면 글이 없다고 답하지 않고 503이다", async () => {
    await withServer(true, async (server) => {
      for (const wrong of [{ ...body, script: { steps: [], replies: [] } }, { script: body.script }]) {
        expect((await put(server, wrong)).status).toBe(400);
      }
      expect((await put(server, body)).status).toBe(503);
      expect((await request(server).get(path)).status).toBe(503);
    });
  });
});

// docker 없이 Nest ingress만 세우고 체험 계정 찾기와 번호 넣기의 guard, 입력 검증, 장애 응답을 실제 HTTP로 확인한다. DB는 닿지 않는 주소다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { operatorTrialAccountV1Operations } from "@eatbid/contracts";

import { signedInSessionAuthenticator } from "../../../../../fixtures/session-authenticator.fixture";
import { createApp } from "../../../../bootstrap/create-app";
import { parseEnvironment } from "../../../../platform/config/environment";
import type { AccountRepository } from "../../application/account-repository";

const origin = "http://localhost:3000";
const find = operatorTrialAccountV1Operations.getOperatorTrialAccount.buildPath({ path: undefined });
const add = operatorTrialAccountV1Operations.addOperatorTrialBusiness.buildPath({ path: { workspaceId: "7" } });
const body = { businessNumber: "900-00-10023" };

async function withServer(granted: boolean, run: (server: Server, registered: unknown[]) => Promise<void>): Promise<void> {
  const registered: unknown[] = [];
  const runtime = await createApp({
    environment: parseEnvironment({ NODE_ENV: "test", PORT: "0", DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test" }),
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    accountRepository: {
      findPrincipalBySubject: async () => ({ principalId: 11n, workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" as const } }),
      registerBusiness: async (input: unknown) => registered.push(input),
    } as unknown as AccountRepository,
    operatorGrantReader: { hasActiveGrant: async () => granted },
    sessionAuthenticator: signedInSessionAuthenticator,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server, registered);
  } finally {
    await runtime.shutdown();
  }
}

describe("운영자 체험 계정 HTTP 경계", () => {
  test("운영자 권한이 없으면 체험 계정을 찾지도 번호를 넣지도 못한다", async () => {
    await withServer(false, async (server, registered) => {
      expect((await request(server).get(find)).status).toBe(403);
      expect((await request(server).post(add).set("Origin", origin).send(body)).status).toBe(403);
      expect(registered).toEqual([]);
    });
  });

  test("번호 꼴이 아니거나 모르는 key가 있으면 400이고, 체험 계정인지 확인하지 못하면 넣지 않고 503이다", async () => {
    await withServer(true, async (server, registered) => {
      const post = (value: object) => request(server).post(add).set("Origin", origin).send(value);
      for (const value of [{}, { businessNumber: "900-00-1002" }, { ...body, workspaceId: "7" }]) {
        expect((await post(value)).status).toBe(400);
      }
      expect((await post(body)).status).toBe(503);
      expect((await request(server).get(find)).status).toBe(503);
      expect(registered).toEqual([]);
    });
  });
});

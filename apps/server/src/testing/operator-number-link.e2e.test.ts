// docker 없이 Nest ingress만 세워 운영자 학습 업체·연결 계정 명령의 guard·계약 경로·입력 검증·장애 응답을 실제 HTTP로 확인한다.
// 정하고 바꾸고 무르는 성공 흐름은 쓰기 transaction이 필요해 DB 통합 시험(number-link.integration)이 진다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { operatorNumberLinkV1Operations } from "@eatbid/contracts";

import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import type { AccountRepository } from "../modules/account/application/account-repository";
import type { OperatorGrantReader } from "../platform/auth/operator-grant-reader";
import { signedInSessionAuthenticator } from "../../fixtures/session-authenticator.fixture";

const environment = parseEnvironment({
  NODE_ENV: "test",
  PORT: "0",
  DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test",
});

const accountRepository = {
  findPrincipalBySubject: async () => ({
    principalId: 11n,
    workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" as const },
  }),
} as unknown as AccountRepository;

async function withServer(grants: OperatorGrantReader, run: (server: Server) => Promise<void>): Promise<void> {
  const runtime = await createApp({
    environment,
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    accountRepository,
    operatorGrantReader: grants,
    sessionAuthenticator: signedInSessionAuthenticator,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server);
  } finally {
    await runtime.shutdown();
  }
}

const origin = "http://localhost:3000";
const operations = operatorNumberLinkV1Operations;
const designatePath = operations.designateLearnedFirm.buildPath({ path: undefined });
const previewPath = operations.previewNumberLink.buildPath({ path: { registeredBusinessId: "10" }, query: { workspaceId: "5" } });
const linkPath = operations.linkBusinessNumber.buildPath({ path: { registeredBusinessId: "10" } });
const relinkPath = operations.relinkBusinessNumber.buildPath({ path: { registeredBusinessId: "10" } });
const cancelPath = operations.cancelNumberLink.buildPath({ path: { businessNumberLinkId: "3" } });
const granted: OperatorGrantReader = { hasActiveGrant: async () => true };

describe("운영자 학습 업체·연결 계정 HTTP 경계", () => {
  test("운영자 권한이 없으면 다섯 operation 모두 403이다", async () => {
    await withServer({ hasActiveGrant: async () => false }, async (server) => {
      expect((await request(server).post(designatePath).set("origin", origin).send({ workspaceId: "1", supplierPartyId: "8001" })).status)
        .toBe(403);
      expect((await request(server).get(previewPath)).status).toBe(403);
      for (const path of [linkPath, relinkPath, cancelPath]) {
        expect((await request(server).post(path).set("origin", origin).send({ workspaceId: "5" })).status).toBe(403);
      }
    });
  });

  test("계약 밖 입력은 400이다 — 행위자는 body로 받지 않고 경로 번호는 양의 정수다", async () => {
    await withServer(granted, async (server) => {
      expect((await request(server).post(designatePath).set("origin", origin).send({ workspaceId: "1" })).status).toBe(400);
      expect((await request(server).post(designatePath).set("origin", origin)
        .send({ workspaceId: "1", supplierPartyId: "8001", actorPrincipalId: "11" })).status).toBe(400);
      // 어느 계정의 묶음으로 옮길지 없이는 정하지 않는다. 사업자번호를 함께 실어도 받지 않는다.
      for (const path of [linkPath, relinkPath]) {
        expect((await request(server).post(path).set("origin", origin).send()).status).toBe(400);
        expect((await request(server).post(path).set("origin", origin).send({ workspaceId: "5", businessNumber: "9000000016" })).status).toBe(400);
      }
      expect((await request(server).get("/api/v1/operator/registered-businesses/10/number-link-preview")).status).toBe(400);
      // 경로 빌더는 틀린 번호를 만들지 않으므로 손으로 쓴 경로로 보낸다. 사업자번호 모양도 경로 값이 되지 않는다.
      expect((await request(server).get("/api/v1/operator/registered-businesses/0/number-link-preview?workspaceId=5")).status).toBe(400);
      expect((await request(server).post("/api/v1/operator/number-links/abc/cancellation").set("origin", origin).send()).status)
        .toBe(400);
    });
  });

  test("쓰기 transaction을 열지 못하면 503 Problem이고 내부 오류를 흘리지 않는다", async () => {
    await withServer(granted, async (server) => {
      for (const response of [
        await request(server).post(designatePath).set("origin", origin).send({ workspaceId: "1", supplierPartyId: "8001" }),
        await request(server).get(previewPath),
        await request(server).post(linkPath).set("origin", origin).send({ workspaceId: "5" }),
        await request(server).post(relinkPath).set("origin", origin).send({ workspaceId: "5" }),
        await request(server).post(cancelPath).set("origin", origin).send(),
      ]) {
        expect(response.status).toBe(503);
        expect(response.headers["content-type"]).toContain("application/problem+json");
        expect(JSON.stringify(response.body)).not.toContain("127.0.0.1");
      }
    });
  });
});

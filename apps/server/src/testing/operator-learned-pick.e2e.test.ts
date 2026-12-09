// docker 없이 Nest ingress만 세워 운영자 학습 맞춤 스위치의 guard·계약 경로·입력 검증·장애 응답을 실제 HTTP로 확인한다.
// 켜고 끄는 성공 흐름은 쓰기 transaction이 필요해 DB 통합 시험(learned-pick-http.integration)이 진다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { operatorLearnedPickV1Operations } from "@eatbid/contracts";

import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import type { AccountRepository } from "../modules/account/application/account-repository";
import type { LearnedPickSwitchStore } from "../modules/procurement/application/learned-pick-switch-store";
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

/** 부르면 기록만 한다. 권한 없는 요청과 잘못된 입력이 저장소에 닿지 않는지 본다. */
function countingStore(calls: string[]): LearnedPickSwitchStore {
  return {
    findEnabled: async () => { calls.push("findEnabled"); return null; },
    listEnabled: async () => { calls.push("listEnabled"); return []; },
    findWorkspaceName: async () => { calls.push("findWorkspaceName"); return null; },
    enable: async () => { calls.push("enable"); },
    disable: async () => { calls.push("disable"); return false; },
  };
}

async function withServer(
  options: { readonly grants: OperatorGrantReader; readonly store: LearnedPickSwitchStore },
  run: (server: Server) => Promise<void>,
): Promise<void> {
  const runtime = await createApp({
    environment,
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    accountRepository,
    operatorGrantReader: options.grants,
    learnedPickSwitchStore: options.store,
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
const operations = operatorLearnedPickV1Operations;
const listPath = operations.listLearnedPickSwitches.buildPath({ path: undefined });
const enablePath = operations.enableLearnedPick.buildPath({ path: undefined });
const disablePath = (workspaceId: string) => operations.disableLearnedPick.buildPath({ path: { workspaceId } });
const granted: OperatorGrantReader = { hasActiveGrant: async () => true };

describe("운영자 학습 맞춤 스위치 HTTP 경계", () => {
  test("계약이 정한 경로에 선다", () => {
    expect(listPath).toBe("/api/v1/operator/learned-pick-switches");
    expect(enablePath).toBe("/api/v1/operator/learned-pick-switches");
    expect(disablePath("4")).toBe("/api/v1/operator/learned-pick-switches/4/disabling");
  });

  test("운영자 권한이 없으면 목록도 켜기·끄기도 403이고 저장소를 부르지 않는다", async () => {
    const calls: string[] = [];
    await withServer({ grants: { hasActiveGrant: async () => false }, store: countingStore(calls) }, async (server) => {
      expect((await request(server).get(listPath)).status).toBe(403);
      expect((await request(server).post(enablePath).set("origin", origin).send({ workspaceId: "4", supplierPartyId: "1946" })).status)
        .toBe(403);
      expect((await request(server).post(disablePath("4")).set("origin", origin).send({})).status).toBe(403);
    });
    expect(calls).toEqual([]);
  });

  test("계약 밖 입력은 400이고 저장소를 부르지 않는다", async () => {
    const calls: string[] = [];
    await withServer({ grants: granted, store: countingStore(calls) }, async (server) => {
      expect((await request(server).post(enablePath).set("origin", origin).send({ workspaceId: "4" })).status).toBe(400);
      expect((await request(server).post(enablePath).set("origin", origin).send({ workspaceId: "abc", supplierPartyId: "1946" })).status)
        .toBe(400);
      // 행위자는 세션에서 온다. body에 실어 보내면 계약 밖 key다.
      expect((await request(server).post(enablePath).set("origin", origin)
        .send({ workspaceId: "4", supplierPartyId: "1946", actorPrincipalId: "1" })).status).toBe(400);
      // 경로 빌더는 틀린 번호를 만들지 않으므로 손으로 쓴 경로로 보낸다.
      expect((await request(server).post(`${listPath}/0/disabling`).set("origin", origin).send({})).status).toBe(400);
    });
    expect(calls).toEqual([]);
  });

  test("쓰기 transaction을 열지 못하면 503 Problem이고 내부 오류를 흘리지 않는다", async () => {
    // 이 시험은 DB 없이 돈다. 스위치 쓰기는 등록 대조와 같은 transaction이어야 해서 그 transaction이 열리지 않으면 닫는다.
    await withServer({ grants: granted, store: countingStore([]) }, async (server) => {
      for (const response of [
        await request(server).get(listPath),
        await request(server).post(enablePath).set("origin", origin).send({ workspaceId: "4", supplierPartyId: "1946" }),
        await request(server).post(disablePath("4")).set("origin", origin).send({}),
      ]) {
        expect(response.status).toBe(503);
        expect(response.headers["content-type"]).toContain("application/problem+json");
        expect(JSON.stringify(response.body)).not.toContain("127.0.0.1");
      }
    });
  });
});

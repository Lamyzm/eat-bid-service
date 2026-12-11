// docker 없이 Nest ingress만 세워 운영자 계정 이용권의 guard·계약 경로·입력 검증·장애 응답을 실제 HTTP로 확인한다.
// 기간 규칙과 쓰기 흐름은 DB 통합 시험(account-pass.integration)이 진다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { operatorAccountPassV1Operations } from "@eatbid/contracts";

import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import type { AccountRepository } from "../modules/account/application/account-repository";
import type { AccountPassStore } from "../modules/entitlement/application/account-pass-store";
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

/** 부르면 기록만 한다. 빈 계정 하나만 있다. */
function countingStore(calls: string[], options: { readonly failing?: boolean } = {}): AccountPassStore {
  return {
    read: async (workspaceId) => {
      calls.push("read");
      if (options.failing === true) throw new Error("db down");
      return workspaceId === 4n ? { workspaceId, passes: [], events: [] } : null;
    },
    readSeats: async (workspaceId) => {
      calls.push("readSeats");
      if (options.failing === true) throw new Error("db down");
      return workspaceId === 4n ? [] : null;
    },
    seatConflicts: async () => {
      calls.push("seatConflicts");
      return [];
    },
    change: async (workspaceIds, work) => {
      calls.push("change");
      if (options.failing === true) throw new Error("db down");
      return work(new Map());
    },
  };
}

async function withServer(
  options: { readonly grants: OperatorGrantReader; readonly store: AccountPassStore },
  run: (server: Server) => Promise<void>,
): Promise<void> {
  const runtime = await createApp({
    environment,
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    accountRepository,
    operatorGrantReader: options.grants,
    accountPassStore: options.store,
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
const operations = operatorAccountPassV1Operations;
const passPath = (workspaceId: string) => operations.getOperatorAccountPass.buildPath({ path: { workspaceId } });
const bulkPath = operations.bulkExtendAccountPasses.buildPath({ path: undefined });
const granted: OperatorGrantReader = { hasActiveGrant: async () => true };
const grantBody = { length: { kind: "months", months: 1 }, reason: "payment" };
const seatsPath = (workspaceId: string) => operations.getOperatorAccountPassSeats.buildPath({ path: { workspaceId } });
const meat = { regionCodeValueId: "21", item: { kind: "atom", atom: "육류" } };

describe("운영자 계정 이용권 HTTP 경계", () => {
  test("계약이 정한 경로에 서고, 일괄 연장은 계정 경로와 겹치지 않는다", () => {
    expect(passPath("4")).toBe("/api/v1/operator/account-passes/4");
    expect(operations.terminateAccountPass.buildPath({ path: { workspaceId: "4" } })).toBe("/api/v1/operator/account-passes/4/termination");
    expect(bulkPath).toBe("/api/v1/operator/account-pass-extensions");
  });

  test("운영자 권한이 없으면 조회도 쓰기도 403이고 저장소를 부르지 않는다", async () => {
    const calls: string[] = [];
    await withServer({ grants: { hasActiveGrant: async () => false }, store: countingStore(calls) }, async (server) => {
      expect((await request(server).get(passPath("4"))).status).toBe(403);
      expect((await request(server).post(passPath("4")).set("origin", origin).send(grantBody)).status).toBe(403);
      expect((await request(server).post(bulkPath).set("origin", origin).send({
        requestId: "8f9d6a52-1d2e-4a43-9a7e-6c3f7a0d0b11", workspaceIds: ["4"], months: 1, reason: "payment",
      })).status).toBe(403);
    });
    await withServer({ grants: { hasActiveGrant: async () => false }, store: countingStore(calls) }, async (server) => {
      expect((await request(server).get(seatsPath("4"))).status).toBe(403);
      expect((await request(server).post(seatsPath("4")).set("origin", origin).send({ seat: meat })).status).toBe(403);
      expect((await request(server).post(`${seatsPath("4")}/9/removal`).set("origin", origin).send({ reason: "customer-request" })).status)
        .toBe(403);
    });
    expect(calls).toEqual([]);
  });

  test("자리는 이용권 판과 다른 경로에서 읽고, 품목 칸을 code value id로 보내거나 고정 밖 사유로 빼면 400이다", async () => {
    const calls: string[] = [];
    await withServer({ grants: granted, store: countingStore(calls) }, async (server) => {
      const found = await request(server).get(seatsPath("4"));
      expect(found.status).toBe(200);
      expect(found.body).toMatchObject({ workspaceId: "4", seats: [] });
      expect((await request(server).get(seatsPath("5"))).status).toBe(404);
      calls.length = 0;
      expect((await request(server).post(seatsPath("4")).set("origin", origin).send({ seat: { regionCodeValueId: "21", itemCodeValueId: "9" } })).status)
        .toBe(400);
      expect((await request(server).post(`${seatsPath("4")}/9/removal`).set("origin", origin).send({ reason: "refund" })).status).toBe(400);
      expect((await request(server).post(passPath("4")).set("origin", origin).send({ ...grantBody, seats: [{ regionCodeValueId: "x", item: meat.item }] })).status)
        .toBe(400);
      expect(calls).toEqual([]);
    });
  });

  test("사유가 없거나 해지 사유를 발급에 쓰는 등 계약 밖 입력은 400이고 저장소를 부르지 않는다", async () => {
    const calls: string[] = [];
    await withServer({ grants: granted, store: countingStore(calls) }, async (server) => {
      expect((await request(server).post(passPath("4")).set("origin", origin).send({ length: grantBody.length })).status).toBe(400);
      expect((await request(server).post(passPath("4")).set("origin", origin).send({ ...grantBody, reason: "refund" })).status).toBe(400);
      expect((await request(server).post(`${passPath("4")}/termination`).set("origin", origin).send({
        confirmWorkspaceId: "4", point: { kind: "now" }, reason: "payment",
      })).status).toBe(400);
      expect((await request(server).post(bulkPath).set("origin", origin).send({
        requestId: "not-a-uuid", workspaceIds: ["4"], months: 1, reason: "payment",
      })).status).toBe(400);
    });
    expect(calls).toEqual([]);
  });

  test("운영자는 계정 판을 읽고, 없는 계정은 404, 저장소 장애는 503이다", async () => {
    await withServer({ grants: granted, store: countingStore([]) }, async (server) => {
      const found = await request(server).get(passPath("4"));
      expect(found.status).toBe(200);
      expect(found.body).toMatchObject({ workspaceId: "4", passes: [], events: [] });
      expect((await request(server).get(passPath("5"))).status).toBe(404);
      expect((await request(server).post(passPath("5")).set("origin", origin).send(grantBody)).status).toBe(404);
    });
    await withServer({ grants: granted, store: countingStore([], { failing: true }) }, async (server) => {
      expect((await request(server).get(passPath("4"))).status).toBe(503);
    });
  });
});

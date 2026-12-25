// docker 없이 Nest ingress만 세우고 운영자 칸 수의 guard, 입력 검증, 장애 응답을 실제 HTTP로 확인한다. DB는 닿지 않는 주소다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { operatorBusinessSlotsV1Operations } from "@eatbid/contracts";

import { signedInSessionAuthenticator } from "../../../../../fixtures/session-authenticator.fixture";
import { createApp } from "../../../../bootstrap/create-app";
import { parseEnvironment } from "../../../../platform/config/environment";
import type { AccountRepository } from "../../../account/application/account-repository";
import type { AccountPassStore, LockedAccountPasses } from "../../application/account-pass-store";

const accountRepository = {
  findPrincipalBySubject: async () => ({ principalId: 11n, workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" as const } }),
} as unknown as AccountRepository;

async function withServer(granted: boolean, run: (server: Server) => Promise<void>, accountPassStore?: AccountPassStore): Promise<void> {
  const runtime = await createApp({
    environment: parseEnvironment({ NODE_ENV: "test", PORT: "0", DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test" }),
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    accountRepository,
    operatorGrantReader: { hasActiveGrant: async () => granted },
    sessionAuthenticator: signedInSessionAuthenticator,
    ...(accountPassStore === undefined ? {} : { accountPassStore }),
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server);
  } finally {
    await runtime.shutdown();
  }
}

const origin = "http://localhost:3000";
const path = operatorBusinessSlotsV1Operations.getOperatorBusinessSlots.buildPath({ path: { workspaceId: "4" } });

describe("운영자 사업장 칸 수 HTTP 경계", () => {
  test("계약이 정한 경로에 서고, 운영자 권한이 없으면 보기도 바꾸기도 403이다", async () => {
    expect(path).toBe("/api/v1/operator/customers/4/business-slots");
    await withServer(false, async (server) => {
      expect((await request(server).get(path)).status).toBe(403);
      expect((await request(server).put(path).set("Origin", origin).send({ slots: 5 })).status).toBe(403);
    });
  });

  test("0칸, 50칸을 넘는 수, 모르는 key는 400이고, DB에 닿지 못하면 정하지 않음이 아니라 503이다", async () => {
    await withServer(true, async (server) => {
      const put = (body: object) => request(server).put(path).set("Origin", origin).send(body);
      for (const body of [{ slots: 0 }, { slots: 51 }, { slots: 2.5 }, {}, { slots: 5, actorPrincipalId: "1" }]) {
        expect((await put(body)).status).toBe(400);
      }
      expect((await put({ slots: 5 })).status).toBe(503);
      expect((await request(server).get(path)).status).toBe(503);
    });
  });

  test("이용권 발급 요청의 칸 수가 이용권과 같은 거래로 넘어가고, 보내지 않은 요청도 그대로 통한다", async () => {
    const saved: number[] = [];
    const locked = {
      history: { workspaceId: 4n, passes: [], events: [] },
      insert: async () => undefined,
      businessSlots: async () => ({ slots: null, activeBusinessCount: 2 }),
      setBusinessSlots: async (input: { readonly slots: number }) => void saved.push(input.slots),
    } as unknown as LockedAccountPasses;
    const store: AccountPassStore = {
      read: async (workspaceId) => ({ workspaceId, passes: [], events: [] }),
      change: async (_ids, work) => work(new Map([[4n, locked]])),
    };
    await withServer(true, async (server) => {
      const post = (body: object) => request(server).post("/api/v1/operator/account-passes/4").set("Origin", origin).send(body);
      const base = { length: { kind: "months", months: 1 }, reason: "payment" };
      expect((await post({ ...base, businessSlots: 6 })).status).toBe(200);
      const old = await post(base);
      expect(old.status).toBe(200);
      // 옛 화면이 모르는 key를 거절하므로 이용권 응답에는 칸 수를 싣지 않는다.
      expect(JSON.stringify(old.body)).not.toContain("lots");
      expect((await post({ ...base, businessSlots: 51 })).status).toBe(400);
      expect(saved).toEqual([6, 2]);
    }, store);
  });
});

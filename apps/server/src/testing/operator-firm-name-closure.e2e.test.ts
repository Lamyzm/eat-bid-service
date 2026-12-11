// docker 없이 Nest ingress만 세우고 운영자 업체 이름 닫기·되돌리기의 guard·계약 경로·응답 schema를 실제 HTTP로 확인한다(#681).
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { operatorFirmNameClosureV1Operations } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";

import { createApp } from "../bootstrap/create-app";
import type { AccountRepository } from "../modules/account/application/account-repository";
import type {
  FirmNameClosureChange,
  FirmNameClosureRecordResult,
  FirmNameClosureStore,
} from "../modules/procurement/application/firm-name-closure-store";
import type { FirmNameClosureReader } from "../modules/procurement/application/firm-name-disclosure";
import type { OperatorGrantReader } from "../platform/auth/operator-grant-reader";
import { parseEnvironment } from "../platform/config/environment";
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
const now = Temporal.Instant.from("2026-12-11T01:00:00Z");

function store(result: FirmNameClosureRecordResult, seen: FirmNameClosureChange[] = []): FirmNameClosureReader & FirmNameClosureStore {
  return {
    closedAmong: async () => new Set(),
    isClosed: async () => false,
    record: async (change) => { seen.push(change); return result; },
  };
}

async function withServer(
  options: { readonly grants: OperatorGrantReader; readonly store: FirmNameClosureReader & FirmNameClosureStore },
  run: (server: Server) => Promise<void>,
): Promise<void> {
  const runtime = await createApp({
    environment,
    clock: fixedClock(now),
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    accountRepository,
    operatorGrantReader: options.grants,
    firmNameClosureStore: options.store,
    sessionAuthenticator: signedInSessionAuthenticator,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server);
  } finally {
    await runtime.shutdown();
  }
}

// 변경 명령은 신뢰한 Origin에서만 받는다. 403의 두 이유(Origin·운영자 권한)를 섞지 않으려고 거절 시험도 Origin을 보낸다.
const origin = "http://localhost:3000";
const granted: OperatorGrantReader = { hasActiveGrant: async () => true };
const path = (supplierPartyId: string) =>
  operatorFirmNameClosureV1Operations.setOperatorFirmNameClosure.buildPath({ path: { supplierPartyId } });
const closing = { state: "closed", verification: "business-registration-number", reason: "대표 본인 요청" };

describe("운영자 업체 이름 닫기 HTTP 경계", () => {
  test("운영자가 아니면 기록에 닿기 전에 403이다", async () => {
    const seen: FirmNameClosureChange[] = [];
    await withServer({ grants: { hasActiveGrant: async () => false }, store: store({ kind: "recorded" }, seen) }, async (server) => {
      const response = await request(server).put(path("9007199254740993")).set("Origin", origin).send(closing);
      expect(response.status).toBe(403);
      expect(seen).toEqual([]);
    });
  });

  test("닫기는 큰 업체 ID와 처리한 운영자를 그대로 기록하고 지금 상태를 돌려준다", async () => {
    const seen: FirmNameClosureChange[] = [];
    await withServer({ grants: granted, store: store({ kind: "recorded" }, seen) }, async (server) => {
      const response = await request(server).put(path("9007199254740993")).set("Origin", origin).send(closing);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ supplierPartyId: "9007199254740993", closed: true, changed: true });
      expect(seen).toEqual([{
        kind: "closed", supplierPartyId: 9_007_199_254_740_993n, verification: "business_registration_number",
        reason: "대표 본인 요청", actorPrincipalId: 11n, occurredAt: now,
      }]);
    });
  });

  test("확인 방법 없는 닫기와 빈 사유는 기록 전에 400이다", async () => {
    const seen: FirmNameClosureChange[] = [];
    await withServer({ grants: granted, store: store({ kind: "recorded" }, seen) }, async (server) => {
      for (const body of [{ state: "closed", reason: "요청" }, { state: "reopened", reason: "   " }]) {
        const response = await request(server).put(path("3")).set("Origin", origin).send(body);
        expect(response.status).toBe(400);
      }
      expect(seen).toEqual([]);
    });
  });

  test("없는 업체는 404, 이미 그 상태면 바뀌지 않았다고 답한다", async () => {
    await withServer({ grants: granted, store: store({ kind: "firm-not-found" }) }, async (server) => {
      const response = await request(server).put(path("3")).set("Origin", origin).send(closing);
      expect(response.status).toBe(404);
    });
    await withServer({ grants: granted, store: store({ kind: "unchanged" }) }, async (server) => {
      const response = await request(server).put(path("3")).set("Origin", origin).send({ state: "reopened", reason: "정정" });
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ supplierPartyId: "3", closed: false, changed: false });
    });
  });
});

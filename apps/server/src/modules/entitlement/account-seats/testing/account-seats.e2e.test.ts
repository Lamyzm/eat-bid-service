// docker 없이 Nest ingress만 세우고 운영자 계정 자리의 guard, 입력 검증, 장애 응답을 실제 HTTP로 확인한다. DB는 닿지 않는 주소다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { operatorAccountSeatV1Operations } from "@eatbid/contracts";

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

const origin = "http://localhost:3000";
const operations = operatorAccountSeatV1Operations;
const seats = operations.getOperatorAccountSeats.buildPath({ path: { workspaceId: "4" } });
const seat = operations.removeOperatorAccountSeat.buildPath({ path: { workspaceId: "4", accountSeatId: "9" } });
const allSeats = operations.listOperatorSeats.buildPath({ path: undefined });
const command = { areaCodeValueIds: ["153"], items: ["육류"] };

describe("운영자 계정 자리 HTTP 경계", () => {
  test("계약이 정한 경로에 서고, 운영자 권한이 없으면 보기, 넣기, 빼기가 모두 403이다", async () => {
    expect([seats, seat, allSeats]).toEqual([
      "/api/v1/operator/customers/4/seats", "/api/v1/operator/customers/4/seats/9", "/api/v1/operator/seats",
    ]);
    await withServer(false, async (server) => {
      expect((await request(server).get(seats)).status).toBe(403);
      expect((await request(server).get(allSeats)).status).toBe(403);
      expect((await request(server).post(seats).set("Origin", origin).send(command)).status).toBe(403);
      expect((await request(server).delete(seat).set("Origin", origin)).status).toBe(403);
    });
  });

  test("빈 고르기, 모르는 품목, 모르는 key와 조건은 400이고, DB에 닿지 못하면 빈 자리가 아니라 503이다", async () => {
    await withServer(true, async (server) => {
      const post = (body: object) => request(server).post(seats).set("Origin", origin).send(body);
      for (const body of [
        {}, { ...command, areaCodeValueIds: [] }, { ...command, items: [] }, { ...command, items: ["품목 제한 없음"] },
        { ...command, areaCodeValueIds: ["0"] }, { ...command, actorPrincipalId: "1" },
      ]) {
        expect((await post(body)).status).toBe(400);
      }
      expect((await post(command)).status).toBe(503);
      expect((await request(server).get(seats)).status).toBe(503);
      expect((await request(server).get(allSeats)).status).toBe(503);
      expect((await request(server).get(allSeats).query({ include: "whole-sido" })).status).toBe(503);
      expect((await request(server).get(allSeats).query({ include: "all" })).status).toBe(400);
      expect((await request(server).delete(seat).set("Origin", origin)).status).toBe(503);
    });
  });
});

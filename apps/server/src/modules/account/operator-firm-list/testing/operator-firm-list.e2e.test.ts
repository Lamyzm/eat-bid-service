// docker 없이 Nest ingress만 세우고 운영자 업체 목록의 guard, 입력 검증, 장애 응답을 실제 HTTP로 확인한다. DB는 닿지 않는 주소다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { operatorFirmListV1Operations } from "@eatbid/contracts";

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

const origin = "http://localhost:3000";
const list = operatorFirmListV1Operations.getOperatorFirmList.buildPath({ path: undefined });
const rulePath = operatorFirmListV1Operations.setOperatorFirmListRule.buildPath({ path: undefined });
const rule = {
  minimumBidCount: 7,
  minimumAverageAwardCount: "1.5",
  awardShareBelow: { value: "0.500000", unit: "ratio" },
  activeWithinDays: 31,
  highBidFloorMultiplier: "1.2000",
  singleSeatShare: { value: "0.750000", unit: "ratio" },
  excludedAreaCodeValueIds: [],
  recommendableShareBelow: { value: "0.300000", unit: "ratio" },
};

describe("운영자 업체 목록 HTTP 경계", () => {
  test("운영자 권한이 없으면 목록 읽기와 기준 적기가 모두 403이다", async () => {
    await withServer(false, async (server) => {
      expect((await request(server).get(list)).status).toBe(403);
      expect((await request(server).put(rulePath).set("Origin", origin).send(rule)).status).toBe(403);
    });
  });

  test("가르지 못하는 기준과 모르는 key는 400이고, DB에 닿지 못하면 빈 목록이 아니라 503이다", async () => {
    await withServer(true, async (server) => {
      const put = (body: object) => request(server).put(rulePath).set("Origin", origin).send(body);
      for (const body of [{}, { ...rule, minimumBidCount: 0 }, { ...rule, highBidFloorMultiplier: "1.0000" }, { ...rule, changedByPrincipalId: "1" },
        { ...rule, recommendableShareBelow: undefined }]) {
        expect((await put(body)).status).toBe(400);
      }
      expect((await put(rule)).status).toBe(503);
      expect((await request(server).get(list)).status).toBe(503);
      expect((await request(server).get(list).query({ include: "recommendable-bids" })).status).toBe(503);
      expect((await request(server).get(list).query({ include: "phone" })).status).toBe(400);
    });
  });
});

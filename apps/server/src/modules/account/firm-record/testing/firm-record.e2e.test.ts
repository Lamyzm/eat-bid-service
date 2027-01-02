// docker 없이 Nest ingress만 세우고 투찰 기록과 링크의 guard, 입력 검증, 장애 응답, 머리를 실제 HTTP로 확인한다. DB는 닿지 않는 주소다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { firmRecordTokenLength, firmRecordV1Operations, operatorFirmRecordLinkV1Operations } from "@eatbid/contracts";

import { signedInSessionAuthenticator } from "../../../../../fixtures/session-authenticator.fixture";
import { createApp } from "../../../../bootstrap/create-app";
import { parseEnvironment } from "../../../../platform/config/environment";
import type { AccountRepository } from "../../application/account-repository";

const accountRepository = {
  findPrincipalBySubject: async () => ({ principalId: 11n, workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" as const } }),
} as unknown as AccountRepository;

async function withServer(granted: boolean, run: (server: Server, logs: readonly string[]) => Promise<void>): Promise<void> {
  const logs: string[] = [];
  const runtime = await createApp({
    environment: parseEnvironment({ NODE_ENV: "test", PORT: "0", DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test" }),
    logWriter: (line) => { logs.push(line); },
    databaseReadiness: { isReady: () => true },
    accountRepository,
    operatorGrantReader: { hasActiveGrant: async () => granted },
    sessionAuthenticator: signedInSessionAuthenticator,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server, logs);
  } finally {
    await runtime.shutdown();
  }
}

const TOKEN = "k".repeat(firmRecordTokenLength);
const record = firmRecordV1Operations.getFirmRecord.buildPath({ path: { token: TOKEN } });
const link = operatorFirmRecordLinkV1Operations.getOperatorFirmRecordLink.buildPath({ path: { supplierPartyId: "42" } });
const METHODS = ["get", "put", "delete"] as const;

describe("투찰 기록 HTTP 경계", () => {
  test("링크를 보고 만들고 끄는 일은 운영자 권한이 없으면 403이고, 업체 번호의 꼴이 다르면 400이다", async () => {
    await withServer(false, async (server) => {
      for (const method of METHODS) {
        expect([method, (await request(server)[method](link).set("Origin", "http://localhost:3000")).status]).toEqual([method, 403]);
      }
    });
    await withServer(true, async (server) => {
      for (const method of METHODS) {
        expect([method, (await request(server)[method](link.replace("42", "042")).set("Origin", "http://localhost:3000")).status]).toEqual([method, 400]);
        // DB에 닿지 못하면 링크가 없다거나 껐다고 답하지 않는다.
        expect([method, (await request(server)[method](link).set("Origin", "http://localhost:3000")).status]).toEqual([method, 503]);
      }
    });
  });

  test("기록은 로그인 없이 물을 수 있고 공유 캐시에 남지 않으며, 링크 값은 어떤 로그에도 적히지 않는다", async () => {
    await withServer(false, async (server, logs) => {
      const unavailable = await request(server).get(record);
      // DB에 닿지 못한 것을 끝난 링크라고 답하지 않는다.
      expect(unavailable.status).toBe(503);
      expect(unavailable.headers["cache-control"]).toBe("private, no-store");
      for (const malformed of [TOKEN.slice(1), `${TOKEN}k`, TOKEN.replace("k", "0"), TOKEN.toUpperCase()]) {
        expect([malformed, (await request(server).get(record.replace(TOKEN, malformed))).status]).toEqual([malformed, 400]);
      }
      expect(logs.length).toBeGreaterThan(0);
      expect(logs.filter((line) => line.toLowerCase().includes(TOKEN.slice(1)))).toEqual([]);
    });
  });
});

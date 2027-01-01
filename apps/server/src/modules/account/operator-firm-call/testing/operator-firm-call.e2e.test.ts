// docker 없이 Nest ingress만 세우고 업체 통화의 guard, 입력 검증, 장애 응답을 실제 HTTP로 확인한다. DB는 닿지 않는 주소다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { operatorFirmCallV1Operations } from "@eatbid/contracts";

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

const operations = operatorFirmCallV1Operations;
const firm = { path: { supplierPartyId: "42" } } as const;
const call = { path: { callId: "5" } } as const;
const result = { result: "later", difficulties: [], memo: null, nextContactOn: null } as const;

/** 모든 operation을 올바른 입력으로 한 번씩 부른다. */
const requests = [
  ["get", operations.getOperatorCallList.buildPath({ path: undefined }), undefined],
  ["post", operations.addOperatorCallListFirm.buildPath(firm), { seatConfirmed: false }],
  ["delete", operations.removeOperatorCallListFirm.buildPath(firm), undefined],
  ["put", operations.setOperatorCallListOrder.buildPath({ path: undefined }), { supplierPartyIds: ["42"] }],
  ["put", operations.holdOperatorFirm.buildPath(firm), undefined],
  ["get", operations.getOperatorCallSheet.buildPath(firm), undefined],
  ["post", operations.startOperatorCall.buildPath(firm), { seatConfirmed: true }],
  ["post", operations.leaveOperatorCall.buildPath(call), undefined],
  ["put", operations.recordOperatorCallResult.buildPath(call), result],
] as const;

describe("업체 통화 HTTP 경계", () => {
  test("운영자 권한이 없으면 모두 403이고, DB에 닿지 못하면 빈 목록이나 성공이 아니라 503이다", async () => {
    expect(requests).toHaveLength(Object.keys(operations).length);
    for (const [granted, status] of [[false, 403], [true, 503]] as const) {
      await withServer(granted, async (server) => {
        for (const [method, path, body] of requests) {
          const sent = request(server)[method](path).set("Origin", "http://localhost:3000");
          expect([path, method, (await (body === undefined ? sent : sent.send(body))).status]).toEqual([path, method, status]);
        }
      });
    }
  });

  test("형식이 다른 번호와 본문은 400이다", async () => {
    await withServer(true, async (server) => {
      const send = (method: "post" | "put", path: string, body: object) => request(server)[method](path).set("Origin", "http://localhost:3000").send(body);
      const resultPath = operations.recordOperatorCallResult.buildPath(call);
      for (const [method, path, body] of [
        ["post", operations.startOperatorCall.buildPath(firm), {}],
        ["post", operations.addOperatorCallListFirm.buildPath(firm).replace("42", "042"), { seatConfirmed: false }],
        ["put", operations.setOperatorCallListOrder.buildPath({ path: undefined }), { supplierPartyIds: [] }],
        ["put", resultPath, { ...result, result: "refused" }],
        ["put", resultPath, { ...result, principalId: "12" }],
        ["put", resultPath, { ...result, difficulties: ["price"] }],
      ] as const) {
        expect([body, (await send(method, path, body)).status]).toEqual([body, 400]);
      }
    });
  });
});

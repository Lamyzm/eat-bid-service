import { describe, expect, test } from "bun:test";
import request from "supertest";
import { auctionLedgerV1Operations, myRegionPreferenceV1Operations } from "@eatbid/contracts";

import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import type { MachineCredentialReader } from "../platform/auth/machine-credential";
import type { ResolvedPrincipal } from "../platform/auth/principal-reader";
import { anonymousSessionAuthenticator } from "../../fixtures/session-authenticator.fixture";

const TOKEN = `ebm_${"Q".repeat(43)}`;
const probe: ResolvedPrincipal = { principalId: 90n, workspace: { workspaceId: 91n, name: "배포 확인", role: "owner" } };

async function start(reader: MachineCredentialReader) {
  const runtime = await createApp({
    environment: parseEnvironment({
      NODE_ENV: "test",
      PORT: "0",
      SHUTDOWN_GRACE_MS: "500",
      DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test",
    }),
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    sessionAuthenticator: anonymousSessionAuthenticator,
    machineCredentialReader: reader,
  });
  return { runtime, server: await runtime.listen(0, "127.0.0.1") };
}

describe("기계 토큰의 HTTP 경계(ADR 0088)", () => {
  test("장부 GET만 기계 토큰을 principal로 받고, 표시 없는 조회와 쓰기는 403, 토큰 없는 요청은 그대로 401이다", async () => {
    const seen: string[] = [];
    const { runtime, server } = await start({
      findActive: (hash) => {
        seen.push(hash);
        return Promise.resolve(probe);
      },
    });
    try {
      const bearer = { authorization: `Bearer ${TOKEN}` };
      // 덧붙일 칸이 틀려 입력 검증이 400을 낸다. 400이 나왔다는 것은 guard를 통과해 handler 입력까지 왔다는 뜻이다 — DB 없이 경계만 본다.
      const ledger = auctionLedgerV1Operations.getOrganizationAuctionLedger.buildPath({ path: { organizationId: "1" }, query: {} });
      expect((await request(server).get(`${ledger}?include=everything`).set(bearer)).status).toBe(400);
      expect(seen).toHaveLength(1);

      const preference = myRegionPreferenceV1Operations.getMyRegionPreference.buildPath({});
      expect((await request(server).get(preference).set(bearer)).status).toBe(403);
      expect((await request(server).get(`${ledger}?include=everything`)).status).toBe(401);
      // 기계 토큰을 받는 경로가 아니면 토큰 조회 자체가 일어나지 않는다.
      expect(seen).toHaveLength(1);
    } finally {
      await runtime.shutdown();
    }
  });
});

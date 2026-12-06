// docker 없이 Nest ingress만 세우고 사업장 공고 값 operation의 운영자 guard·계약 경로·입력 검증·장애 표현을 실제 HTTP로 확인한다.
// 값 고르기 자체는 use case 단위 시험(get-business-bid-value.test.ts)이 본다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { myBusinessBidValueV1Operations } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";
import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import type { AccountRepository } from "../modules/account/application/account-repository";
import type { OpenAuctionReader } from "../modules/procurement/application/open-auction-reader";
import type { OperatorGrantReader } from "../platform/auth/operator-grant-reader";
import type { SessionAuthenticator } from "../platform/auth/session-authenticator";
import { anonymousSessionAuthenticator, signedInSessionAuthenticator } from "../../fixtures/session-authenticator.fixture";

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

const operation = myBusinessBidValueV1Operations.getMyBusinessBidValue;
const path = operation.buildPath({ path: { businessId: "41" }, query: { bidNo: "E261204-702470-0" } });

async function withServer(
  options: { readonly grants: OperatorGrantReader; readonly reads?: number[]; readonly session?: SessionAuthenticator },
  run: (server: Server) => Promise<void>,
): Promise<void> {
  const reader: OpenAuctionReader = {
    listOpen: async () => {
      options.reads?.push(1);
      return {
        kind: "page",
        page: {
          auctions: [], nextCursor: null, sampleCount: 0, eligibilityMatchedCount: 0, eligibilityUnobservedCount: 0,
          snapshotLineage: null, orgSummaryLineage: null,
        },
      };
    },
  };
  const runtime = await createApp({
    environment,
    clock: fixedClock(Temporal.Instant.from("2026-12-06T05:00:00Z")),
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    openAuctionReader: reader,
    accountRepository,
    operatorGrantReader: options.grants,
    sessionAuthenticator: options.session ?? signedInSessionAuthenticator,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server);
  } finally {
    await runtime.shutdown();
  }
}

const granted: OperatorGrantReader = { hasActiveGrant: async () => true };

describe("사업장 공고 값 HTTP 경계", () => {
  test("세션이 없으면 401이고 공고를 읽지 않는다", async () => {
    const reads: number[] = [];
    await withServer({ grants: granted, reads, session: anonymousSessionAuthenticator }, async (server) => {
      expect((await request(server).get(path)).status).toBe(401);
    });
    expect(reads).toEqual([]);
  });

  test("운영자 권한이 없으면 403이고 공고를 읽지 않는다", async () => {
    const reads: number[] = [];
    await withServer({ grants: { hasActiveGrant: async () => false }, reads }, async (server) => {
      const response = await request(server).get(path);
      expect(response.status).toBe(403);
      expect(response.headers["cache-control"]).toContain("no-store");
    });
    expect(reads).toEqual([]);
  });

  test("공고번호 꼴이 다르거나 사업자번호를 query로 보내면 400이다", async () => {
    await withServer({ grants: granted }, async (server) => {
      const base = operation.openApiPath.replace("{businessId}", "41");
      expect((await request(server).get(`${base}?bidNo=2797346`)).status).toBe(400);
      expect((await request(server).get(base)).status).toBe(400);
      expect((await request(server).get(`${path}&businessNumber=1248100998`)).status).toBe(400);
      expect((await request(server).get(operation.openApiPath.replace("{businessId}", "0") + "?bidNo=E261204-702470-0")).status).toBe(400);
    });
  });

  test("등록 사업장을 읽을 저장소가 없으면 503 Problem이며 내부 오류를 흘리지 않는다", async () => {
    // 이 시험은 DB 없이 돈다. 소유 판정을 읽을 스냅샷이 열리지 않는다.
    await withServer({ grants: granted }, async (server) => {
      const response = await request(server).get(path);
      expect(response.status).toBe(503);
      expect(response.headers["content-type"]).toContain("application/problem+json");
      expect(JSON.stringify(response.body)).not.toContain("127.0.0.1");
    });
  });
});

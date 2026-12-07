// docker 없이 Nest ingress만 세우고 사업장 eaT 관측 operation의 Origin 검사·세션 guard·계약 경로·입력 검증·장애 표현을 실제 HTTP로
// 확인한다. 남기는 규칙은 use case 단위 시험이, 한 줄로 모이는지는 DB 통합 시험이 본다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { myBusinessEatObservationV1Operations } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";
import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import type { AccountRepository } from "../modules/account/application/account-repository";
import type { OpenAuctionReader } from "../modules/procurement/application/open-auction-reader";
import type { SessionAuthenticator } from "../platform/auth/session-authenticator";
import { anonymousSessionAuthenticator, signedInSessionAuthenticator } from "../../fixtures/session-authenticator.fixture";

const EXTENSION_ORIGIN = `chrome-extension://${"p".repeat(32)}`;
const environment = parseEnvironment({
  NODE_ENV: "test",
  PORT: "0",
  DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test",
  CORS_ORIGINS: `http://localhost:3000,${EXTENSION_ORIGIN}`,
});

const accountRepository = {
  findPrincipalBySubject: async () => ({
    principalId: 11n,
    workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" as const },
  }),
} as unknown as AccountRepository;

const operation = myBusinessEatObservationV1Operations.recordMyBusinessEatObservation;
const path = operation.buildPath({ path: { businessId: "41" }, query: undefined });
const body = { bidNo: "E261202-706533-0", ability: { able: true }, submittedAmount: { amount: "3532994.00", currency: "KRW" } };

async function withServer(
  options: { readonly reads?: number[]; readonly session?: SessionAuthenticator },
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
    clock: fixedClock(Temporal.Instant.from("2026-12-07T01:00:00Z")),
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    openAuctionReader: reader,
    accountRepository,
    sessionAuthenticator: options.session ?? signedInSessionAuthenticator,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server);
  } finally {
    await runtime.shutdown();
  }
}

describe("사업장 eaT 관측 HTTP 경계", () => {
  test("허용 목록에 없는 Origin이나 Origin 없는 요청은 403이고 공고를 읽지 않는다", async () => {
    const reads: number[] = [];
    await withServer({ reads }, async (server) => {
      expect((await request(server).post(path).send(body)).status).toBe(403);
      expect((await request(server).post(path).set("Origin", "https://evil.example").send(body)).status).toBe(403);
      expect((await request(server).post(path).set("Origin", `chrome-extension://${"a".repeat(32)}`).send(body)).status).toBe(403);
    });
    expect(reads).toEqual([]);
  });

  test("세션이 없으면 401이다", async () => {
    await withServer({ session: anonymousSessionAuthenticator }, async (server) => {
      expect((await request(server).post(path).set("Origin", EXTENSION_ORIGIN).send(body)).status).toBe(401);
    });
  });

  test("본문 꼴이 다르면 400이다 — 사업자번호나 원문을 실으면 받지 않는다", async () => {
    await withServer({}, async (server) => {
      const post = (payload: unknown) => request(server).post(path).set("Origin", EXTENSION_ORIGIN).send(payload as object);
      expect((await post({ ...body, bidNo: "2797346" })).status).toBe(400);
      expect((await post({ ...body, businessNumber: "1248100998" })).status).toBe(400);
      expect((await post({ ...body, submittedAmount: 3532994 })).status).toBe(400);
      expect((await post({ ...body, ability: { able: true, reason: "x" } })).status).toBe(400);
      const zero = operation.openApiPath.replace("{businessId}", "0");
      expect((await request(server).post(zero).set("Origin", EXTENSION_ORIGIN).send(body)).status).toBe(400);
    });
  });

  test("확장 origin은 Origin 검사를 지나고, 등록 사업장을 읽을 저장소가 없으면 503 Problem이며 내부 오류를 흘리지 않는다", async () => {
    await withServer({}, async (server) => {
      const response = await request(server).post(path).set("Origin", EXTENSION_ORIGIN).send(body);
      expect(response.status).toBe(503);
      expect(response.headers["content-type"]).toContain("application/problem+json");
      expect(response.headers["cache-control"]).toContain("no-store");
      expect(JSON.stringify(response.body)).not.toContain("127.0.0.1");
    });
  });
});

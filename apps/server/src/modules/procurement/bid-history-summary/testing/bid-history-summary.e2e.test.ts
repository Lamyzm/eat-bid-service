// docker 없이 Nest ingress만 세우고 지난 1년 넣은 공고 요약 operation의 세션 guard·계약 경로·입력 검증·장애 표현을 실제 HTTP로 확인한다. 남의 사업장
// 403은 저장소 없이 닿을 수 없어 controller에 거절하는 use case를 끼워 확인한다. 세는 규칙은 use case 단위 시험과 DB 통합 시험이 본다(#1325).
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import { ForbiddenException } from "@nestjs/common";
import { Effect } from "effect";
import request from "supertest";
import { myBidHistorySummaryV1Operations } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";

import { anonymousSessionAuthenticator, signedInSessionAuthenticator } from "../../../../../fixtures/session-authenticator.fixture";
import { createApp } from "../../../../bootstrap/create-app";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import type { SessionAuthenticator } from "../../../../platform/auth/session-authenticator";
import { parseEnvironment } from "../../../../platform/config/environment";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { RegisteredBusinessForbidden, type AccountRepository } from "../../../account/application/account-repository";
import type { SummarizeMyBidHistory } from "../application/summarize-my-bid-history";
import { BidHistorySummaryController } from "../presentation/http/bid-history-summary.controller";

const principal = { principalId: 11n, workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" as const } };
const path = myBidHistorySummaryV1Operations.summarizeMyBidHistory.buildPath({ path: undefined, query: {} });

async function withServer(session: SessionAuthenticator, run: (server: Server) => Promise<void>): Promise<void> {
  const runtime = await createApp({
    environment: parseEnvironment({
      NODE_ENV: "test",
      PORT: "0",
      DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test",
    }),
    clock: fixedClock(Temporal.Instant.from("2026-12-24T03:00:00Z")),
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    accountRepository: { findPrincipalBySubject: async () => principal } as unknown as AccountRepository,
    sessionAuthenticator: session,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server);
  } finally {
    await runtime.shutdown();
  }
}

describe("지난 1년 넣은 공고 요약 HTTP 경계(#1325)", () => {
  test("세션이 없으면 401이다", async () => {
    await withServer(anonymousSessionAuthenticator, async (server) => {
      expect((await request(server).get(path)).status).toBe(401);
    });
  });

  test("사업장 id 꼴이 다르거나 모르는 조건이면 400이고, 저장소가 없으면 503 Problem이며 내부 주소를 흘리지 않는다", async () => {
    await withServer(signedInSessionAuthenticator, async (server) => {
      expect((await request(server).get(path).query({ businessId: "0" })).status).toBe(400);
      expect((await request(server).get(path).query({ months: "6" })).status).toBe(400);
      const unavailable = await request(server).get(path).query({ businessId: ["3", "4"] });
      expect(unavailable.status).toBe(503);
      expect(unavailable.headers["content-type"]).toContain("application/problem+json");
      expect(JSON.stringify(unavailable.body)).not.toContain("127.0.0.1");
    });
  });

  test("남의 사업장 id는 403으로 닫고, 고른 id와 세션의 작업공간만 use case에 넘긴다", async () => {
    const asked: Parameters<SummarizeMyBidHistory["execute"]>[0][] = [];
    const refusing = {
      execute: (input: Parameters<SummarizeMyBidHistory["execute"]>[0]) => {
        asked.push(input);
        return Effect.fail(new RegisteredBusinessForbidden());
      },
    } as unknown as SummarizeMyBidHistory;
    const controller = new BidHistorySummaryController(refusing, new EffectRunner());
    const caller = principal as unknown as ResolvedPrincipal;
    await expect(controller.summarize(caller, { businessId: ["3", "999"] })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(controller.summarize(caller, {})).rejects.toBeInstanceOf(ForbiddenException);
    expect(asked).toEqual([
      { workspaceId: 7n, businessIds: [3n, 999n] },
      { workspaceId: 7n, businessIds: null },
    ]);
  });
});

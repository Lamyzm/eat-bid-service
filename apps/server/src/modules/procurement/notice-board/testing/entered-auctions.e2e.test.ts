// docker 없이 Nest ingress만 세우고 개찰 전 넣은 공고 operation의 세션 guard·계약 경로·입력 검증·장애 표현을 실제 HTTP로 확인한다. 남의 사업장 403은
// 저장소 없이 닿을 수 없어 controller에 거절하는 use case를 끼워 확인한다. 고르는 규칙은 use case 단위 시험과 DB 통합 시험이 본다(#1334).
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import { ForbiddenException } from "@nestjs/common";
import { Effect } from "effect";
import request from "supertest";
import { myEnteredAuctionsV1Operations, myNoticeValueStatesV1Operations } from "@eatbid/contracts";
import { canonicalDecimal, fixedClock, krw, Temporal } from "@eatbid/domain";

import { anonymousSessionAuthenticator, signedInSessionAuthenticator } from "../../../../../fixtures/session-authenticator.fixture";
import { createApp } from "../../../../bootstrap/create-app";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import type { SessionAuthenticator } from "../../../../platform/auth/session-authenticator";
import { parseEnvironment } from "../../../../platform/config/environment";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { RegisteredBusinessForbidden, type AccountRepository } from "../../../account/application/account-repository";
import type { GetMyNoticeValues } from "../application/get-my-notice-values";
import type { ListMyEnteredAuctions } from "../application/list-my-entered-auctions";
import type { ListMyRecentBidAreas } from "../application/list-my-recent-bid-areas";
import { NoticeBoardController } from "../presentation/http/notice-board.controller";

const principal = { principalId: 11n, workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" as const } };
const path = myEnteredAuctionsV1Operations.listMyEnteredAuctions.buildPath({ path: undefined, query: {} });
const statesPath = myNoticeValueStatesV1Operations.listMyNoticeValueStates.buildPath({ path: undefined, query: { ids: ["8101"] } });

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

describe("개찰 전 넣은 공고 HTTP 경계(#1334)", () => {
  test("세션이 없으면 401이다", async () => {
    await withServer(anonymousSessionAuthenticator, async (server) => {
      expect((await request(server).get(path)).status).toBe(401);
      expect((await request(server).get(statesPath)).status).toBe(401);
    });
  });

  test("사업장 id 꼴이 다르거나 모르는 조건이면 400이고, 저장소가 없으면 빈 목록이 아니라 503 Problem이다", async () => {
    await withServer(signedInSessionAuthenticator, async (server) => {
      expect((await request(server).get(path).query({ businessId: "0" })).status).toBe(400);
      expect((await request(server).get(path).query({ ids: "8101" })).status).toBe(400);
      expect((await request(server).get(path).query({ include: "values" })).status).toBe(400);
      const unavailable = await request(server).get(path).query({ businessId: ["3", "4"] });
      expect(unavailable.status).toBe(503);
      expect(unavailable.headers["content-type"]).toContain("application/problem+json");
      expect(JSON.stringify(unavailable.body)).not.toContain("127.0.0.1");
    });
  });

  test("값이 있는지 묻는 조회도 id 없이는 400이고, 저장소가 없으면 503 Problem이다(#1546)", async () => {
    await withServer(signedInSessionAuthenticator, async (server) => {
      expect((await request(server).get(statesPath.split("?")[0]!)).status).toBe(400);
      const unavailable = await request(server).get(statesPath);
      expect(unavailable.status).toBe(503);
      expect(unavailable.headers["content-type"]).toContain("application/problem+json");
    });
  });

  test("남의 사업장 id는 403으로 닫고, 고른 id와 세션의 작업공간만 use case에 넘긴다", async () => {
    const asked: Parameters<ListMyEnteredAuctions["execute"]>[0][] = [];
    const refusing = {
      execute: (input: Parameters<ListMyEnteredAuctions["execute"]>[0]) => {
        asked.push(input);
        return Effect.fail(new RegisteredBusinessForbidden());
      },
    } as unknown as ListMyEnteredAuctions;
    const controller = new NoticeBoardController({} as GetMyNoticeValues, {} as ListMyRecentBidAreas, refusing, new EffectRunner());
    const caller = principal as unknown as ResolvedPrincipal;
    await expect(controller.enteredAuctions(caller, { businessId: ["3", "999", "3"] })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(controller.enteredAuctions(caller, {})).rejects.toBeInstanceOf(ForbiddenException);
    expect(asked).toEqual([
      { workspaceId: 7n, businessIds: [3n, 999n] },
      { workspaceId: 7n, businessIds: null },
    ]);
  });

  test("`include=amounts`를 보낸 요청에만 넣은 금액을 싣고, 값 상태 조회는 장부에 남기지 않는 읽기로 묻는다(#1546)", async () => {
    const entered = {
      execute: () => Effect.succeed({
        asOf: Temporal.Instant.from("2026-12-24T03:00:00Z"),
        truncated: false,
        auctions: [{
          auctionAttemptId: 8101n,
          observedAt: Temporal.Instant.from("2026-12-24T01:00:00Z"),
          bids: [{ registeredBusinessId: 3n, amount: krw(canonicalDecimal("908390.00", 2)), rate: null }],
        }],
      }),
    } as unknown as ListMyEnteredAuctions;
    const asked: Parameters<GetMyNoticeValues["execute"]>[0][] = [];
    const values = {
      execute: (input: Parameters<GetMyNoticeValues["execute"]>[0]) => {
        asked.push(input);
        return Effect.fail(new RegisteredBusinessForbidden());
      },
    } as unknown as GetMyNoticeValues;
    const controller = new NoticeBoardController(values, {} as ListMyRecentBidAreas, entered, new EffectRunner());
    const caller = principal as unknown as ResolvedPrincipal;
    expect((await controller.enteredAuctions(caller, {})).auctions[0]).not.toHaveProperty("amounts");
    expect((await controller.enteredAuctions(caller, { include: ["amounts"] })).auctions[0]?.amounts).toEqual([
      { businessId: "3", amount: { amount: "908390.00", currency: "KRW" }, rate: null },
    ]);
    await expect(controller.valueStates(caller, { ids: ["8101"] })).rejects.toBeInstanceOf(ForbiddenException);
    expect(asked.map(({ shown, auctionAttemptIds, businessIds }) => [shown, auctionAttemptIds, businessIds])).toEqual([["states", [8101n], null]]);
  });
});

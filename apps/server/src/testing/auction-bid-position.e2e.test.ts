// docker 없이 Nest ingress만 세우고 세션 guard·공고 배정·계약 경로·응답 schema를 실제 HTTP로 확인한다. 저장소는 주입한 port다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { auctionBidPositionV1ResponseSchema, auctionV1Operations } from "@eatbid/contracts";
import { bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";
import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import type { AccountRepository } from "../modules/account/application/account-repository";
import type { AuctionReader, AuctionRecord } from "../modules/procurement/application/auction-reader";
import { auctionId } from "../modules/procurement/domain/auction-id";
import type { OperatorGrantReader } from "../platform/auth/operator-grant-reader";
import { signedInSessionAuthenticator } from "../../fixtures/session-authenticator.fixture";
import { accountPassReaderFor, noticeSeatReaderFor } from "../../fixtures/amount-access.fixture";
import type { AccountPassReader } from "../modules/entitlement/application/account-pass-store";
import type { NoticeSeatReader } from "../modules/entitlement/shared/notice-seats/application/notice-seat-reader";

const environment = parseEnvironment({
  NODE_ENV: "test",
  PORT: "0",
  DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test",
});

const auction: AuctionRecord = {
  auctionId: auctionId(9_007_199_254_740_993n),
  revisionId: 9_007_199_254_740_995n,
  title: "김해 육류",
  status: "OPEN",
  displayBidNumber: null,
  announcedAt: Temporal.Instant.from("2026-10-01T00:00:00Z"),
  deadlineAt: Temporal.Instant.from("2026-10-07T02:00:00Z"),
  openedAt: null,
  baseAmount: krw(canonicalDecimal("17159500.00", 2)),
  plannedAmount: null,
  organization: null,
  terms: { floorRate: bidRate(canonicalDecimal("90.000", 3)), awardMethod: null },
  location: null,
  classification: null,
  participation: {
    latest: { bidCount: 52, observedAt: Temporal.Instant.from("2026-10-07T01:00:00Z") },
    dayEarlier: null,
  },
  latestObservation: { state: "reflected" },
  provenance: {
    sourceSystem: "eat",
    externalBidId: "external-opaque-id",
    observationId: 6n,
    normalizedRecordId: 7n,
    contentSha256: "a".repeat(64),
  },
};

const accountRepository = {
  findPrincipalBySubject: async () => ({
    principalId: 11n,
    workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" as const },
  }),
} as unknown as AccountRepository;

const path = auctionV1Operations.bidPosition.buildPath({ path: { auctionId: "9007199254740993" } });

async function withServer(
  options: {
    readonly reader?: AuctionReader;
    readonly grants: OperatorGrantReader;
    /** 계정 이용권이다. 주지 않으면 요청 계정(7)이 지금 이용권을 가졌다. */
    readonly passes?: AccountPassReader;
    /** 계정 자리와 이용권이다. 주지 않으면 공고가 열리는 지역의 자리에 들었고 이용권은 `passes`다. */
    readonly seats?: NoticeSeatReader;
  },
  run: (server: Server) => Promise<void>,
): Promise<void> {
  const runtime = await createApp({
    environment,
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    auctionReader: options.reader ?? { findById: async () => auction },
    accountRepository,
    operatorGrantReader: options.grants,
    noticeSeatReader: options.seats ?? noticeSeatReaderFor(undefined, undefined, options.passes ?? accountPassReaderFor([7n])),
    sessionAuthenticator: signedInSessionAuthenticator,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server);
  } finally {
    await runtime.shutdown();
  }
}

const granted: OperatorGrantReader = { hasActiveGrant: async () => true };

describe("추천 투찰가 HTTP 경계", () => {
  test("공고를 맡은 워크스페이스면 원 단위 금액과 규칙 근거를 함께 낸다", async () => {
    await withServer({ grants: granted }, async (server) => {
      const response = await request(server).get(path);
      expect(response.status).toBe(200);
      expect(response.body.auctionId).toBe("9007199254740993");
      expect(response.body.rule).toEqual({
        version: "2026-10-10", trainedThrough: "2025-12", validatedFrom: "2026-01", validatedThrough: "2026-08",
      });
      expect(response.body.result.state).toBe("applicable");
      expect(response.body.result.band).toEqual({ minBidCount: 40, maxBidCount: 69 });
      expect(response.body.result.bidCountBasis).toEqual({ kind: "observed", bidCount: 52 });
      expect(response.body.result.selection).toBe("training");
      expect(response.body.result.evidence).toBe("clear");
      expect(response.body.result.holdout).toMatchObject({ month: "2026-09", tickets: 2 });
      expect(response.body.result.positions[0]).toMatchObject({
        order: 1,
        amount: { amount: "15227341.00", currency: "KRW" },
        baseRelativeRate: { value: "88.7400", unit: "percentage-points" },
      });
      expect(response.body.participation).toEqual({ bidCount: 52, observedAt: "2026-10-07T01:00:00Z" });
      // 이 시험은 DB 없이 돈다. 내 시장 조회가 실패해도 전국 규칙은 살아 있고, 맞춤 금액만 계산하지 못했다고 말한다.
      expect(response.body.marketPick).toMatchObject({
        version: "2026-10-10",
        windowMonths: 3,
        minimumRounds: 70,
        result: { state: "not-applicable", reasons: ["market-data-unavailable"], marketRounds: null },
      });
    });
  });

  test("include=morning-habit을 보낼 때만 아침 갱신 칸을 싣고, 모르는 include는 400이다", async () => {
    await withServer({ grants: granted }, async (server) => {
      const plain = await request(server).get(path);
      expect(plain.status).toBe(200);
      // 요청하지 않으면 key 자체가 없어야 옛 web의 strict 응답 검증이 통과한다.
      expect(Object.keys(plain.body)).not.toContain("morningHabit");
      const habit = await request(server).get(path).query({ include: "morning-habit" });
      expect(habit.status).toBe(200);
      // 이 시험은 DB 없이 돈다. 시장을 못 읽어도 다른 금액은 살아 있고 이 칸만 계산하지 못했다고 말한다.
      expect(habit.body.morningHabit).toMatchObject({
        version: "2026-10-11",
        coverageThreshold: { value: "0.300000", unit: "ratio" },
        validatedLeadMinutes: 10,
        result: { state: "not-applicable", reasons: ["market-data-unavailable"], coverage: null },
      });
      expect(habit.body.morningHabit.evidence).toHaveLength(3);
      expect((await request(server).get(path).query({ include: "everything" })).status).toBe(400);
    });
  });

  test("운영자 권한은 묻지 않고, 이용권이 있는 계정이면 운영자가 아니어도 금액을 받는다", async () => {
    let asked = 0;
    const broken: OperatorGrantReader = { hasActiveGrant: async () => { asked++; throw new Error("private grant failure"); } };
    await withServer({ grants: broken }, async (server) => {
      const response = await request(server).get(path);
      expect(response.status).toBe(200);
      expect(auctionBidPositionV1ResponseSchema.safeParse(response.body).success).toBe(true);
      expect(asked).toBe(0);
    });
  });

  test("이용권이 없는 계정은 운영자여도 응답 모양을 바꾸지 않고 FORBIDDEN 403이며 까닭을 흘리지 않는다", async () => {
    for (const passes of [accountPassReaderFor([]), accountPassReaderFor([99n])]) {
      await withServer({ grants: granted, passes }, async (server) => {
        const response = await request(server).get(path);
        expect(response.status).toBe(403);
        expect(response.headers["content-type"]).toContain("application/problem+json");
        expect(response.body.code).toBe("FORBIDDEN");
        expect(JSON.stringify(response.body)).not.toContain("workspace");
      });
    }
  });

  test("공고가 계정의 자리에 열리지 않으면 이용권이 있어도 FORBIDDEN 403이며 자리라는 까닭을 흘리지 않는다", async () => {
    const seats = noticeSeatReaderFor(["15660"], new Map([[9_007_199_254_740_993n, ["15653"]]]));
    await withServer({ grants: granted, seats }, async (server) => {
      const response = await request(server).get(path);
      expect(response.status).toBe(403);
      expect(response.body.code).toBe("FORBIDDEN");
      expect(JSON.stringify(response.body)).not.toContain("seat");
    });
  });

  test("표에 없는 하한율이면 금액 없이 사유만 내고, 마감 전 관측은 추정 근거를 함께 낸다", async () => {
    const outside: AuctionRecord = {
      ...auction,
      terms: { floorRate: bidRate(canonicalDecimal("82.995", 3)), awardMethod: null },
    };
    await withServer({ grants: granted, reader: { findById: async () => outside } }, async (server) => {
      const response = await request(server).get(path);
      expect(response.status).toBe(200);
      expect(response.body.result).toEqual({ state: "not-applicable", reasons: ["floor-rate-outside-rule"] });
    });
    const early: AuctionRecord = {
      ...auction,
      participation: { latest: { bidCount: 36, observedAt: Temporal.Instant.from("2026-10-06T14:00:00Z") }, dayEarlier: null },
    };
    await withServer({ grants: granted, reader: { findById: async () => early } }, async (server) => {
      const response = await request(server).get(path);
      expect(response.body.result.bidCountBasis).toEqual({
        kind: "estimated", observedBidCount: 36, hoursBeforeDeadline: 12, estimatedBidCount: 49,
      });
    });
  });

  test("없는 공고와 저장소 장애를 404와 503으로 나눈다", async () => {
    for (const [reader, status] of [
      [{ findById: async () => null }, 404],
      [{ findById: async () => { throw new Error("private connection failure"); } }, 503],
    ] as const) {
      await withServer({ grants: granted, reader }, async (server) => {
        const response = await request(server).get(path);
        expect(response.status).toBe(status);
        expect(JSON.stringify(response.body)).not.toContain("private");
      });
    }
  });
});

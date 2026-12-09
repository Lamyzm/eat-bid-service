// docker 없이 Nest ingress만 세우고 운영자 업체 검색·최근 본 업체의 guard·계약 경로·응답 schema를 실제 HTTP로 확인한다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { operatorFirmLedgerV1Operations, operatorFirmV1Operations } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";

import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import type { AccountRepository } from "../modules/account/application/account-repository";
import type { FirmSearchQuery, OperatorFirmCandidateRecord, OperatorFirmReader } from "../modules/procurement/application/operator-firm-reader";
import type { OperatorRecentFirmStore } from "../modules/procurement/application/operator-recent-firm-store";
import type { OperatorGrantReader } from "../platform/auth/operator-grant-reader";
import { signedInSessionAuthenticator } from "../../fixtures/session-authenticator.fixture";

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

const candidate: OperatorFirmCandidateRecord = {
  supplierPartyId: 9_007_199_254_740_993n,
  supplierLabel: "가나식품",
  businessNumber: "9000000016",
  lastOpenedAt: Temporal.Instant.from("2026-11-28T02:00:00Z"),
  latestAreas: [{ codeValueId: 15653n, code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" }],
};

const unseen: OperatorFirmCandidateRecord = {
  supplierPartyId: 7n,
  supplierLabel: null,
  businessNumber: "9000000035",
  lastOpenedAt: null,
  latestAreas: null,
};

function reader(asked: FirmSearchQuery[] = []): OperatorFirmReader {
  return { search: async (query) => { asked.push(query); return [candidate, unseen]; }, read: async () => null, identify: async () => null };
}

interface StoreCalls {
  readonly recorded: Parameters<OperatorRecentFirmStore["record"]>[0][];
  readonly listed: bigint[];
}

function store(calls: StoreCalls, exists = true): OperatorRecentFirmStore {
  return {
    list: async (principalId) => {
      calls.listed.push(principalId);
      return [{ supplierPartyId: candidate.supplierPartyId, supplierLabel: "가나식품", businessNumber: null, viewedAt: Temporal.Instant.from("2026-12-05T03:00:00Z") }];
    },
    record: async (input) => {
      calls.recorded.push(input);
      return exists ? "recorded" : "firm-not-found";
    },
  };
}

async function withServer(
  options: { readonly grants: OperatorGrantReader; readonly firms?: OperatorFirmReader; readonly recent?: OperatorRecentFirmStore },
  run: (server: Server) => Promise<void>,
): Promise<void> {
  const runtime = await createApp({
    environment,
    clock: fixedClock(Temporal.Instant.from("2026-12-05T03:00:00Z")),
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    accountRepository,
    operatorGrantReader: options.grants,
    operatorFirmReader: options.firms ?? reader(),
    operatorRecentFirmStore: options.recent ?? store({ recorded: [], listed: [] }),
    sessionAuthenticator: signedInSessionAuthenticator,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server);
  } finally {
    await runtime.shutdown();
  }
}

// 변경 명령은 신뢰한 Origin에서만 받는다. 403의 두 이유(Origin·운영자 권한)를 섞지 않으려고 운영자 거절 시험도 Origin을 보낸다.
const origin = "http://localhost:3000";
const operations = operatorFirmV1Operations;
const granted: OperatorGrantReader = { hasActiveGrant: async () => true };
const searchPath = (q: string) => operations.searchOperatorFirms.buildPath({ path: undefined, query: { q } });
const recentPath = operations.listOperatorRecentFirms.buildPath({ path: undefined });
const recordPath = (supplierPartyId: string) => operations.recordOperatorRecentFirm.buildPath({ path: { supplierPartyId } });

describe("운영자 업체 검색 HTTP 경계", () => {
  test("운영자 권한이 없으면 검색·목록·남기기 모두 403이고 저장소를 부르지 않는다", async () => {
    const asked: FirmSearchQuery[] = [];
    const calls: StoreCalls = { recorded: [], listed: [] };
    await withServer({ grants: { hasActiveGrant: async () => false }, firms: reader(asked), recent: store(calls) }, async (server) => {
      expect((await request(server).get(searchPath("가나식품"))).status).toBe(403);
      expect((await request(server).get(recentPath)).status).toBe(403);
      expect((await request(server).put(recordPath("9007199254740993")).set("origin", origin)).status).toBe(403);
      expect(asked).toEqual([]);
      expect(calls).toEqual({ recorded: [], listed: [] });
    });
  });

  test("후보마다 번호를 텍스트로 내고 최근 명단의 개찰 시각과 그 공고 지역을 싣는다", async () => {
    await withServer({ grants: granted }, async (server) => {
      const response = await request(server).get(searchPath("가나 식품"));
      expect(response.status).toBe(200);
      expect(operations.searchOperatorFirms.successResponses[200].schema.safeParse(response.body).success).toBe(true);
      expect(response.body).toEqual({
        firms: [{
          supplierPartyId: "9007199254740993",
          supplierLabel: "가나식품",
          businessNumber: "9000000016",
          lastOpenedAt: "2026-11-28T02:00:00Z",
          latestEligibilityAreas: [{ codeValueId: "15653", code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" }],
        }, {
          supplierPartyId: "7",
          supplierLabel: null,
          businessNumber: "9000000035",
          lastOpenedAt: null,
          latestEligibilityAreas: null,
        }],
      });
    });
  });

  test("한 글자 검색어는 계약이 400으로 막는다", async () => {
    await withServer({ grants: granted }, async (server) => {
      // buildPath는 계약대로 거부하므로 검증 전 경로에 한 글자를 직접 붙인다.
      const bare = searchPath("가나").split("?")[0];
      expect((await request(server).get(`${bare}?q=${encodeURIComponent("가")}`)).status).toBe(400);
    });
  });
});

describe("운영자 최근 본 업체 HTTP 경계", () => {
  test("목록과 남기기의 주인은 요청이 아니라 세션의 운영자다", async () => {
    const calls: StoreCalls = { recorded: [], listed: [] };
    await withServer({ grants: granted, recent: store(calls) }, async (server) => {
      const listed = await request(server).get(recentPath);
      expect(listed.status).toBe(200);
      expect(listed.body).toEqual({
        firms: [{ supplierPartyId: "9007199254740993", supplierLabel: "가나식품", businessNumber: null, viewedAt: "2026-12-05T03:00:00Z" }],
      });
      const recorded = await request(server).put(recordPath("9007199254740993")).set("origin", origin);
      expect(recorded.status).toBe(200);
      expect(calls.recorded).toEqual([{
        principalId: 11n,
        supplierPartyId: 9_007_199_254_740_993n,
        viewedAt: Temporal.Instant.from("2026-12-05T03:00:00Z"),
        keep: 10,
      }]);
      expect(calls.listed).toEqual([11n, 11n]);
    });
  });

  test("없는 업체를 남기면 404이고 형식이 틀린 번호는 400이다", async () => {
    await withServer({ grants: granted, recent: store({ recorded: [], listed: [] }, false) }, async (server) => {
      const missing = await request(server).put(recordPath("5")).set("origin", origin);
      expect(missing.status).toBe(404);
      expect(missing.headers["content-type"]).toContain("application/problem+json");
      expect((await request(server).put(recordPath("9").replace(/9$/u, "abc")).set("origin", origin)).status).toBe(400);
    });
  });
});

describe("운영자 업체 장부 HTTP 경계", () => {
  const ledgerPath = (supplierPartyId: string, fromMonth = "2026-09", throughMonth = "2026-11") =>
    operatorFirmLedgerV1Operations.getOperatorFirmLedger.buildPath({ path: { supplierPartyId }, query: { fromMonth, throughMonth } });

  test("운영자 권한이 없으면 업체를 찾기 전에 403이다", async () => {
    const identified: bigint[] = [];
    const firms: OperatorFirmReader = { ...reader(), identify: async (id) => { identified.push(id); return null; } };
    await withServer({ grants: { hasActiveGrant: async () => false }, firms }, async (server) => {
      expect((await request(server).get(ledgerPath("7"))).status).toBe(403);
      expect(identified).toEqual([]);
    });
  });

  test("없는 업체는 404이고 뒤집힌 창은 400이다", async () => {
    await withServer({ grants: granted }, async (server) => {
      expect((await request(server).get(ledgerPath("7"))).status).toBe(404);
      expect((await request(server).get(ledgerPath("7", "2026-11", "2026-09"))).status).toBe(400);
    });
  });
});

// docker 없이 Nest ingress만 세우고 머리 검색의 검색어 검증·계약 경로·응답 schema를 실제 HTTP로 확인한다(#321).
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { directoryV1Operations } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";

import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import type { DirectoryReader } from "../modules/procurement/application/directory-reader";
import type { EligibilityAreaReader } from "../modules/procurement/application/eligibility-area-reader";
import { signedInSessionAuthenticator } from "../../fixtures/session-authenticator.fixture";

const environment = parseEnvironment({
  NODE_ENV: "test",
  PORT: "0",
  DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test",
});

const directoryReader: DirectoryReader = {
  organizationNames: async () => [{ organizationId: 9_007_199_254_740_993n, label: "김해중앙초등학교" }],
  openAuctions: async () => [{
    auctionAttemptId: 10_475_530n,
    organizationId: 9_007_199_254_740_993n,
    title: "김해중앙초 식재료(축산)",
    displayBidNo: "E261211-706791-0",
    closesAt: Temporal.Instant.from("2026-12-14T01:00:00Z"),
    floorRate: null,
  }],
  activeRoundSummaryBuildId: async () => 4961n,
  areaAuctionCounts: async () => new Map([[460n, 1392]]),
  auctionsByBidNumber: async () => [],
};

const eligibilityAreaReader: EligibilityAreaReader = {
  listAreas: async () => ({
    scheme: "eat:eligibility-area",
    groups: [{
      all: { codeValueId: 48n, code: "15000", scheme: "eat:eligibility-area", label: "경남/전체" },
      parts: [{ codeValueId: 460n, code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" }],
    }],
    areaCount: 2,
    unlabeledAreaCount: 0,
  }),
  previewCoverage: async () => {
    throw new Error("검색은 미리보기를 부르지 않는다");
  },
};

async function withServer(run: (server: Server) => Promise<void>): Promise<void> {
  const runtime = await createApp({
    environment,
    clock: fixedClock(Temporal.Instant.from("2026-12-11T03:00:00Z")),
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    directoryReader,
    eligibilityAreaReader,
    sessionAuthenticator: signedInSessionAuthenticator,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server);
  } finally {
    await runtime.shutdown();
  }
}

const search = directoryV1Operations.searchDirectory;

describe("머리 검색 HTTP 경계", () => {
  test("한 글자 검색어와 모르는 종류는 400이다", async () => {
    await withServer(async (server) => {
      // buildPath는 계약대로만 주소를 만들어 한 글자를 거절하므로 손 주소로 보낸다.
      expect((await request(server).get(`${search.openApiPath}?q=${encodeURIComponent("김")}`)).status).toBe(400);
      expect((await request(server).get(`${search.openApiPath}?q=${encodeURIComponent("김해")}&kind=firm`)).status).toBe(400);
    });
  });

  test("학교·지역·공고번호 묶음을 계약 schema대로 내고 숫자 id는 문자열이다", async () => {
    await withServer(async (server) => {
      const response = await request(server).get(search.buildPath({ path: undefined, query: { q: "김해" } }));
      expect(response.status).toBe(200);
      expect(search.successResponses[200].schema.safeParse(response.body).success).toBe(true);
      expect(response.body.organizations.rows[0]).toMatchObject({
        organizationId: "9007199254740993",
        label: "김해중앙초등학교",
        openAuctionCount: 1,
        openAuctions: [{ auctionAttemptId: "10475530", closesAt: "2026-12-14T01:00:00Z" }],
      });
      expect(response.body.areas).toMatchObject({
        window: { fromMonth: "2025-12", throughMonth: "2026-11" },
        roundSummaryBuildId: "4961",
        rows: [{ area: { codeValueId: "460", label: "경남/김해시" }, auctionCount: 1392 }],
      });
      expect(response.body.auctions).toEqual({ totalCount: 0, rows: [] });
    });
  });
});

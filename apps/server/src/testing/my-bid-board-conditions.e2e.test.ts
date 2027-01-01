// docker 없이 Nest ingress만 세우고 넣을 공고 조건(#919)의 세션 guard·남의 사업장 403·짝 규칙 400·응답 schema를 실제 HTTP로 확인한다.
// 저장소는 주입한 port다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import {
  myBidBoardArrivalsV1Operations,
  myBidBoardArrivalsV1ResponseSchema,
  myBidBoardFacetsV1Operations,
  myBidBoardFacetsV1ResponseSchema,
  myBidBoardV1Operations,
  myBidBoardV1ResponseSchema,
} from "@eatbid/contracts";
import { bidRate, canonicalDecimal, fixedClock, krw, Temporal } from "@eatbid/domain";
import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import type { AccountRepository } from "../modules/account/application/account-repository";
import type { RegionPreferenceRepository } from "../modules/account/application/region-preference-repository";
import type { BidBoardArrivalReader } from "../modules/procurement/application/bid-board-arrival-reader";
import type { BidBoardFacetReader } from "../modules/procurement/application/bid-board-facet-reader";
import type { BusinessAreaReader } from "../modules/procurement/application/business-area-reader";
import type { OpenAuctionReader, OpenAuctionRecord } from "../modules/procurement/application/open-auction-reader";
import type { OperatorGrantReader } from "../platform/auth/operator-grant-reader";
import { signedInSessionAuthenticator } from "../../fixtures/session-authenticator.fixture";
import { accountPassReaderFor, noticeSeatReaderFor } from "../../fixtures/amount-access.fixture";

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

const row: OpenAuctionRecord = {
  auctionAttemptId: 2_797_346n,
  organization: { organizationId: 1n, label: "주촌초등학교", type: "school" },
  itemLabel: "육류 , 가금류",
  title: "(주촌초등학교) 2026년 11월 식재료(육류) 구입 소액수의 공고",
  displayBidNo: "G2026-1013",
  soloBidMethod: null,
  changeKind: null,
  floorRate: bidRate(canonicalDecimal("90.000", 3)),
  region: null,
  eligibilityAreas: null,
  termsRevisionId: 9n,
  closesAt: Temporal.Instant.from("2026-10-13T01:00:00Z"),
  baseAmount: krw(canonicalDecimal("8756540.00", 2)),
  bidCount: 52,
  observedAt: Temporal.Instant.from("2026-10-12T00:40:00Z"),
  sourceLastChangedAt: null,
  orgSummary: null,
};

/** 사업장 501은 김해(15653)를 넣는다. 다른 계정의 사업장은 이 계정 목록에 없다. */
const businessAreaReader: BusinessAreaReader = {
  read: async () => [{
    registeredBusinessId: 501n,
    source: "past-bids",
    areas: [{ codeValueId: 15653n, code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" }],
  }],
};

interface Calls { listed: number; counted: number; compared: number }

async function withServer(run: (server: Server, calls: Calls) => Promise<void>): Promise<void> {
  const calls: Calls = { listed: 0, counted: 0, compared: 0 };
  const openAuctionReader: OpenAuctionReader = {
    listOpen: async () => {
      calls.listed += 1;
      return {
        kind: "page",
        page: {
          auctions: [row], nextCursor: null, sampleCount: 1, eligibilityMatchedCount: 1, eligibilityUnobservedCount: 0,
          snapshotLineage: null, orgSummaryLineage: null,
        },
      };
    },
  };
  const bidBoardFacetReader: BidBoardFacetReader = {
    count: async () => {
      calls.counted += 1;
      return {
        openAuctionBuildId: 31n, total: 1,
        byBusiness: new Map([[501n, 1]]), byArea: new Map([[15653n, 1]]), byItem: new Map([["육류", 1]]), byDue: new Map([["30d", 1]]),
      };
    },
  };
  const bidBoardArrivalReader: BidBoardArrivalReader = {
    listArrivals: async () => {
      calls.compared += 1;
      return { kind: "rows", ids: [{ auctionAttemptId: row.auctionAttemptId, arrivedAt: null }], throughBuildId: 31n };
    },
  };
  const runtime = await createApp({
    environment,
    clock: fixedClock(Temporal.Instant.from("2026-10-12T00:47:00Z")),
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    openAuctionReader,
    regionPreferenceRepository: { readPreference: async () => null } as unknown as RegionPreferenceRepository,
    noticeSeatReader: noticeSeatReaderFor(undefined, undefined, accountPassReaderFor([7n])),
    businessAreaReader,
    bidBoardFacetReader,
    bidBoardArrivalReader,
    accountRepository,
    operatorGrantReader: { hasActiveGrant: async () => false } satisfies OperatorGrantReader,
    sessionAuthenticator: signedInSessionAuthenticator,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server, calls);
  } finally {
    await runtime.shutdown();
  }
}

const boardPath = myBidBoardV1Operations.getMyBidBoard.buildPath({ path: undefined });
const facetsPath = myBidBoardFacetsV1Operations.getMyBidBoardFacets.buildPath({ path: undefined });
const arrivalsPath = myBidBoardArrivalsV1Operations.listMyBidBoardArrivals.buildPath({ path: undefined, query: { sinceBuildId: "30" } });

describe("넣을 공고 조건 HTTP 경계(#919)", () => {
  test("세 경로 모두 남의 사업장 id면 읽지 않고 403이다", async () => {
    await withServer(async (server, calls) => {
      const board = await request(server).get(boardPath).query({ areaBasis: "business", businessId: ["501", "999"] });
      const facets = await request(server).get(facetsPath).query({ businessId: "999" });
      const arrivals = await request(server).get(arrivalsPath).query({ businessId: "999" });
      expect([board.status, facets.status, arrivals.status]).toEqual([403, 403, 403]);
      expect(calls).toEqual({ listed: 0, counted: 0, compared: 0 });
    });
  });

  test("사업장 조건과 사업장 칸은 사업장 기준에서만, cursor는 쪽 모드에서만, 업체 칸은 둘러보기에서만 받는다", async () => {
    await withServer(async (server, calls) => {
      const statuses = await Promise.all([
        request(server).get(boardPath).query({ businessId: "501" }),
        request(server).get(boardPath).query({ eligibilityAreaId: "15653" }),
        request(server).get(boardPath).query({ include: "business-cells" }),
        request(server).get(boardPath).query({ areaBasis: "business", cursor: "3" }),
        request(server).get(boardPath).query({ firm: "7", areaBasis: "business", businessId: "501" }),
        request(server).get(boardPath).query({ areaBasis: "business", include: "firm-cell" }),
      ].map(async (pending) => (await pending).status));
      expect(statuses).toEqual([400, 400, 400, 400, 400, 400]);
      expect(calls.listed).toBe(0);
    });
  });

  // 사업장 칸은 계정 학습 지정·번호 연결 DB를 읽어 이 harness로는 503이다. 칸의 갈래는 use case 시험이 본다.
  test("사업장 기준 쪽 모드는 고른 사업장의 지역으로 쪽 정보를 싣고 계약 schema를 지킨다", async () => {
    await withServer(async (server) => {
      const response = await request(server).get(boardPath)
        .query({ areaBasis: "business", page: "deadline-groups", businessId: "501" });
      expect(response.status).toBe(200);
      const body = myBidBoardV1ResponseSchema.parse(response.body);
      if (body.regionPreference !== "confirmed") throw new Error("사업장 지역이 있어야 한다");
      expect(body.rows.map((entry) => entry.auctionId)).toEqual([String(row.auctionAttemptId)]);
      expect(body.page).toEqual({ nextCursor: null, openAuctionBuildId: null, valueLedgerAt: "2026-10-12T00:47:00Z" });
    });
  });

  test("요청하지 않은 옛 web 응답에는 사업장 칸·쪽 key가 없다", async () => {
    await withServer(async (server) => {
      const response = await request(server).get(boardPath).query({ areaBasis: "business" });
      expect(response.status).toBe(200);
      expect(Object.keys(response.body)).not.toContain("page");
      expect(Object.keys(response.body.rows[0])).not.toContain("businessCells");
    });
  });

  test("조건 건수와 바뀐 줄은 계약 schema대로 싣고, 바뀐 줄은 보낸 build가 없으면 400이다", async () => {
    await withServer(async (server) => {
      const facets = await request(server).get(facetsPath).query({ businessId: "501", due: "7d" });
      expect(facets.status).toBe(200);
      expect(myBidBoardFacetsV1ResponseSchema.parse(facets.body).byBusiness).toEqual([{ businessId: "501", count: 1 }]);
      const arrivals = await request(server).get(arrivalsPath);
      expect(arrivals.status).toBe(200);
      expect(myBidBoardArrivalsV1ResponseSchema.parse(arrivals.body)).toMatchObject({ kind: "rows", throughBuildId: "31" });
      const missing = await request(server).get(myBidBoardFacetsV1Operations.getMyBidBoardFacets.openApiPath.replace("facets", "arrivals"));
      expect(missing.status).toBe(400);
    });
  });
});
